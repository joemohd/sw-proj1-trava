import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import Stripe from 'stripe';

export const PLATFORM_CURRENCY = 'usd';

export const MIN_CHARGE_CENTS = 50;

@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  private client?: Stripe;

  get stripe(): Stripe {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new ServiceUnavailableException('Payments are not set up: STRIPE_SECRET_KEY is missing in .env.');
    }
    this.client ??= new Stripe(key);
    return this.client;
  }

  get isTestMode(): boolean {
    return (process.env.STRIPE_SECRET_KEY ?? '').startsWith('sk_test_');
  }

  get webhookSecret(): string | undefined {
    return process.env.STRIPE_WEBHOOK_SECRET || undefined;
  }

  async call<T>(action: string, request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (error instanceof Stripe.errors.StripeError) {
        this.logger.warn(`Stripe ${action} failed: ${error.message}`);
        throw new BadGatewayException(`Stripe could not ${action}: ${error.message}`);
      }
      throw error;
    }
  }
}

interface StripeIdentifiable {
  id: string;
}

export function stripeId(value: string | StripeIdentifiable | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (typeof value === 'string') {
    return value;
  }
  return value.id;
}
