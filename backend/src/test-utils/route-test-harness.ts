import { INestApplication, Provider, Type, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { Types } from 'mongoose';
import { ACCESS_TOKEN_COOKIE } from '../auth/auth.helper.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { User, UserActivityStatus, UserRole } from '../database/schemas/user.schema.js';

export const VALID_ID = '665f1c2e9b1e8a0012345678';
export const VALID_ID_2 = '665f1c2e9b1e8a0012345679';
export const VALID_ID_3 = '665f1c2e9b1e8a001234567a';
export const INVALID_ID = 'not-an-id';

export interface TestActor {
  _id: Types.ObjectId;
  id: string;
  role: UserRole;
  status: UserActivityStatus;
  isVerified: boolean;
  mustChangePassword?: boolean;
  sessionVersion?: number;
}

function makeActor(
  role: UserRole,
  opts: Partial<Omit<TestActor, '_id' | 'id' | 'role'>> = {},
): TestActor {
  const _id = new Types.ObjectId();
  return {
    _id,
    id: _id.toString(),
    role,
    status: opts.status ?? UserActivityStatus.ACTIVE,
    isVerified: opts.isVerified ?? true,
    mustChangePassword: opts.mustChangePassword ?? false,
    sessionVersion: opts.sessionVersion ?? 0,
  };
}

export const ACTORS = {
  user: makeActor(UserRole.USER),
  unverifiedUser: makeActor(UserRole.USER, { isVerified: false }),
  otherUser: makeActor(UserRole.USER),
  admin: makeActor(UserRole.ADMIN),
  hotelMod: makeActor(UserRole.HOTEL_MODERATOR),
  airlineMod: makeActor(UserRole.AIRLINE_MODERATOR),
  suspendedUser: makeActor(UserRole.USER, { status: UserActivityStatus.SUSPENDED }),
  inactiveUser: makeActor(UserRole.USER, { status: UserActivityStatus.INACTIVE }),
  mustChangePwUser: makeActor(UserRole.USER, { mustChangePassword: true }),
  staleSessionUser: makeActor(UserRole.USER, { sessionVersion: 2 }),
} as const;

const actorMap = new Map<string, TestActor>(
  Object.values(ACTORS).map((actor) => [actor.id, actor]),
);

const TEST_JWT_SECRET = 'unit-test-jwt-secret';

export interface RouteTestCookieOverrides {
  type?: string;
  sessionVersion?: number;
  expiresIn?: number;
  secret?: string;
}

export interface RouteTestHarness {
  app: INestApplication;
  jwt: JwtService;
  cookieFor: (
    actor: TestActor,
    overrides?: RouteTestCookieOverrides,
  ) => Promise<string>;
}

export interface CreateRouteTestAppOptions {
  controllers: Type<unknown>[];
  providers: Provider[];
  rawBody?: boolean;
}

export async function createRouteTestApp(
  options: CreateRouteTestAppOptions,
): Promise<RouteTestHarness> {
  const jwt = new JwtService({ secret: TEST_JWT_SECRET });

  const moduleRef = await Test.createTestingModule({
    controllers: options.controllers,
    providers: [
      ...options.providers,
      { provide: JwtService, useValue: jwt },
      {
        provide: getModelToken(User.name),
        useValue: {
          findById: (id: string) => {
            const query = {
              select: () => query,
              lean: () => query,
              exec: async () => actorMap.get(id) ?? null,
            };
            return query;
          },
        },
      },
      { provide: APP_GUARD, useClass: JwtAuthGuard },
      { provide: APP_GUARD, useClass: RolesGuard },
    ],
  }).compile();

  const app = moduleRef.createNestApplication({ rawBody: options.rawBody ?? false });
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

  const cookieFor: RouteTestHarness['cookieFor'] = async (actor, overrides = {}) => {
    let signer: JwtService;
    if (overrides.secret) {
      signer = new JwtService({ secret: overrides.secret });
    } else {
      signer = jwt;
    }
    let signOptions: Parameters<JwtService['signAsync']>[1];
    if (overrides.expiresIn !== undefined) {
      signOptions = { expiresIn: overrides.expiresIn };
    }
    const token = await signer.signAsync(
      {
        sub: actor.id,
        role: actor.role,
        type: overrides.type ?? 'access',
        sessionVersion: overrides.sessionVersion ?? actor.sessionVersion ?? 0,
      },
      signOptions,
    );
    return `${ACCESS_TOKEN_COOKIE}=${token}`;
  };

  return { app, jwt, cookieFor };
}
