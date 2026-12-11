import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import { ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import type { Connection, Types } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { MailService } from '../src/auth/mail.service.js';
import type { MailMessage } from '../src/auth/auth.types.js';
import { UploadService } from '../src/common/upload/upload.service.js';
import { StripeService } from '../src/payments/stripe.service.js';

function loadEnvIfNeeded(): void {
  const envPath = path.resolve(import.meta.dirname, '../.env');
  if (!fs.existsSync(envPath)) {
    return;
  }
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const eq = trimmed.indexOf('=');
    if (eq === -1) {
      continue;
    }
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvIfNeeded();

if (process.env.MONGODB_URI?.startsWith('mongodb+srv://')) {
  dns.setServers(['1.1.1.1', '8.8.8.8']);
}

interface CapturedEmail extends MailMessage {
  sentAt: Date;
}

interface FakeStripePaymentError {
  message: string;
}

interface FakeStripePaymentIntent {
  id: string;
  client_secret: string;
  amount: number;
  amount_received: number;
  currency: string;
  status: string;
  created: number;
  metadata: Record<string, string>;
  latest_charge: string;
  last_payment_error: FakeStripePaymentError | null;
}

interface FakeStripeRefund {
  id: string;
  payment_intent: string;
  amount: number;
  amount_received?: number;
  currency: string;
  status: string;
  created: number;
  metadata: Record<string, string>;
  failure_reason?: string;
}

interface FakeCreatePaymentIntentParams {
  amount: number;
  currency: string;
  metadata?: Record<string, string>;
}

interface FakeConfirmPaymentIntentParams {
  payment_method: string;
}

interface FakeCreateRefundParams {
  payment_intent: string;
  amount?: number;
  metadata?: Record<string, string>;
}

class FakeStripeService {
  private seq = 1;
  private intents = new Map<string, FakeStripePaymentIntent>();
  private refunds = new Map<string, FakeStripeRefund>();

  readonly isTestMode = true;
  readonly webhookSecret = 'whsec_e2e_test_secret';

  readonly stripe = {
    paymentIntents: {
      create: async (params: FakeCreatePaymentIntentParams) => {
        const id = `pi_e2e_${this.seq++}_${Date.now()}`;
        const intent = {
          id,
          client_secret: `${id}_secret_test`,
          amount: params.amount,
          amount_received: 0,
          currency: params.currency,
          status: 'requires_payment_method',
          metadata: params.metadata ?? {},
          created: Math.floor(Date.now() / 1000),
          latest_charge: `ch_e2e_${this.seq}`,
          last_payment_error: null,
        };
        this.intents.set(id, intent);
        return intent;
      },
      confirm: async (id: string, params: FakeConfirmPaymentIntentParams) => {
        const intent = this.intents.get(id);
        if (!intent) {
          throw new Error(`Unknown PaymentIntent ${id}`);
        }
        if (params.payment_method === 'pm_card_chargeDeclined') {
          intent.status = 'requires_payment_method';
          intent.amount_received = 0;
          intent.last_payment_error = { message: 'Your card was declined.' };
        } else {
          intent.status = 'succeeded';
          intent.amount_received = intent.amount;
          intent.last_payment_error = null;
        }
        return intent;
      },
      retrieve: async (id: string) => {
        const intent = this.intents.get(id);
        if (!intent) {
          throw new Error(`Unknown PaymentIntent ${id}`);
        }
        return intent;
      },
      cancel: async (id: string) => {
        const intent = this.intents.get(id);
        if (!intent) {
          return { id, status: 'canceled' };
        }
        intent.status = 'canceled';
        return intent;
      },
    },
    refunds: {
      create: async (params: FakeCreateRefundParams) => {
        const intent = this.intents.get(params.payment_intent);
        const id = `re_e2e_${this.seq++}_${Date.now()}`;
        const refund = {
          id,
          payment_intent: params.payment_intent,
          amount: params.amount ?? intent?.amount ?? 0,
          currency: intent?.currency ?? 'usd',
          status: 'succeeded',
          created: Math.floor(Date.now() / 1000),
          metadata: params.metadata ?? {},
        };
        this.refunds.set(id, refund);
        return refund;
      },
      retrieve: async (id: string) => {
        const refund = this.refunds.get(id);
        if (!refund) {
          throw new Error(`Unknown Refund ${id}`);
        }
        return refund;
      },
    },
    webhooks: {
      constructEvent: (rawBody: Buffer, signature: string, secret: string) => {
        if (!signature || secret !== this.webhookSecret) {
          throw new Error('Invalid webhook signature');
        }
        return JSON.parse(rawBody.toString('utf8'));
      },
    },
  };

  async call<T>(_action: string, fn: () => Promise<T>): Promise<T> {
    return fn();
  }
}

export interface E2eContext {
  app: NestExpressApplication;
  connection: Connection;
  sentEmails: CapturedEmail[];
  stripe: FakeStripeService;
  adminCookie: string[];
  close: () => Promise<void>;
}

export async function bootE2eApp(): Promise<E2eContext> {
  const sentEmails: CapturedEmail[] = [];
  const stripe = new FakeStripeService();

  const mailMock = {
    send: async (message: MailMessage): Promise<boolean> => {
      sentEmails.push({ ...message, sentAt: new Date() });
      return true;
    },
  };

  const uploadMock = {
    uploadImage: async () => ({
      url: `https://res.cloudinary.com/demo/image/upload/e2e-${Date.now()}.png`,
    }),
  };

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(MailService)
    .useValue(mailMock)
    .overrideProvider(UploadService)
    .useValue(uploadMock)
    .overrideProvider(StripeService)
    .useValue(stripe)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true });
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.init();

  const connection = app.get<Connection>(getConnectionToken());

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@trava.local').trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'AdminPass123';
  const loginRes = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ emailAddress: adminEmail, password: adminPassword })
    .expect(200);
  const adminCookie = loginRes.headers['set-cookie'] as unknown as string[];

  return {
    app,
    connection,
    sentEmails,
    stripe,
    adminCookie,
    close: async () => {
      await app.close();
    },
  };
}

export interface RegisterAndVerifyUserOptions {
  prefix: string;
  fullName?: string;
  countryId: string | Types.ObjectId;
  password?: string;
}

export interface RegisteredE2eUser {
  id: string;
  email: string;
  username: string;
  password: string;
  cookies: string[];
}

export async function registerAndVerifyUser(
  ctx: E2eContext,
  opts: RegisterAndVerifyUserOptions,
): Promise<RegisteredE2eUser> {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const email = `${opts.prefix}.${suffix}@e2e.test`;
  const username = `${opts.prefix}_${suffix}`.toLowerCase().replace(/[^a-z0-9._]/g, '_').slice(0, 30);
  const password = opts.password ?? 'Password123';

  const regRes = await request(ctx.app.getHttpServer())
    .post('/api/auth/register')
    .send({
      fullName: opts.fullName ?? `E2E ${opts.prefix}`,
      emailAddress: email,
      username,
      password,
      acceptedTerms: true,
      countryOfOriginId: String(opts.countryId),
    })
    .expect(201);

  const mail = [...ctx.sentEmails].reverse().find((m) => m.to.toLowerCase() === email.toLowerCase());
  const tokenMatch = mail?.html?.match(/token=([^"&<\s]+)/) ?? mail?.text?.match(/token=([^\s]+)/);
  if (!tokenMatch) {
    throw new Error(`Verification token not found in captured email for ${email}`);
  }

  await request(ctx.app.getHttpServer())
    .get(`/api/auth/verify-email?token=${encodeURIComponent(tokenMatch[1])}`)
    .expect(200);

  const loginRes = await request(ctx.app.getHttpServer())
    .post('/api/auth/login')
    .send({ emailAddress: email, password })
    .expect(200);

  return {
    id: regRes.body.user.id,
    email,
    username,
    password,
    cookies: loginRes.headers['set-cookie'] as unknown as string[],
  };
}
