import { HttpException, HttpStatus } from '@nestjs/common';
import bcrypt from 'bcrypt';
import type { CookieOptions, Response } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import type { Types } from 'mongoose';
import { UserActivityStatus, UserRole } from '../database/schemas/user.schema.js';
import type {
  EmailVerificationPayload,
  IssuedTokens,
  JwtPayload,
  LoginAttemptsUpdate,
  MailMessage,
  UserRecord,
} from './auth.types.js';
import type { UserProfileDto } from './dto/auth-response.dto.js';

const BCRYPT_ROUNDS = 12;
const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60_000;
export const PASSWORD_RESET_TTL_MS = 30 * 60_000;
export const EMAIL_VERIFICATION_TTL_SECONDS = 24 * 60 * 60;
export const VERIFICATION_RESEND_COOLDOWN_MS = 60_000;

export const ACCESS_TOKEN_COOKIE = 'access_token';
export const REFRESH_TOKEN_COOKIE = 'refresh_token';
const REFRESH_TOKEN_PATH = '/api/auth';

export const MESSAGES = {
  invalidCredentials: 'Invalid email or password.',
  sessionExpired: 'Your session has expired. Please log in again.',
  emailTaken: 'This email is already registered.',
  usernameTaken: 'This username is already taken.',
  unknownCountry: 'countryOfOriginId does not match a known country.',
  invalidVerificationLink: 'This verification link is invalid or has expired.',
  emailVerified: 'Your email address has been verified.',
  verificationResent: 'If that account exists and is not verified yet, a new verification link has been sent.',
  loggedOut: 'You have been logged out.',
  forgotPassword: 'If an account with that email exists, a password reset link has been sent.',
  invalidResetLink: 'This password reset link is invalid or has expired.',
  passwordReset: 'Your password has been reset. Please log in with your new password.',
  wrongCurrentPassword: 'Current password is incorrect.',
  samePassword: 'New password must be different from the current password.',
  passwordChangeRequired: 'You must set a new password before logging in. Provide newPassword.',
  passwordChanged: 'Your password has been changed.',
  suspended: 'Your account has been suspended.',
  deactivated: 'This account has been deactivated.',
} as const;

export const generateToken = (): string => randomBytes(32).toString('hex');

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, BCRYPT_ROUNDS);

export const passwordMatches = (password: string, hash: string): Promise<boolean> => bcrypt.compare(password, hash);

export const accessTokenPayload = (
  userId: Types.ObjectId | string,
  role: UserRole,
  sessionVersion = 0,
  sessionId?: Types.ObjectId | string,
): JwtPayload => ({
  sub: String(userId),
  role,
  type: 'access',
  ...(sessionVersion > 0 && { sessionVersion }),
  ...(sessionId && { sessionId: String(sessionId) }),
});

export const emailVerificationPayload = (userId: Types.ObjectId | string): EmailVerificationPayload => ({
  sub: String(userId),
  type: 'verify-email',
});

export const buildFrontendLink = (frontendUrl: string, path: string, token: string): string =>
  `${frontendUrl}/${path}?token=${encodeURIComponent(token)}`;

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export const normalizeUsername = (username: string): string => username.trim().toLowerCase();

export const expiryDate = (durationMs: number, now = Date.now()): Date => new Date(now + durationMs);

export const isExpired = (date: Date | string, now = Date.now()): boolean => new Date(date).getTime() <= now;

export const toProfile = (user: UserRecord): UserProfileDto => ({
  id: user._id.toString(),
  fullName: user.fullName,
  emailAddress: user.emailAddress,
  username: user.username,
  role: user.role,
  isVerified: user.isVerified,
});

export const isBlocked = (status: UserActivityStatus): boolean =>
  status === UserActivityStatus.SUSPENDED || status === UserActivityStatus.INACTIVE;

export const blockedStatusMessage = (status: UserActivityStatus): string => {
  if (status === UserActivityStatus.SUSPENDED) {
    return MESSAGES.suspended;
  }
  return MESSAGES.deactivated;
};

export interface DuplicateKeyError {
  code: 11000;
  keyPattern?: Record<string, unknown>;
}

interface ErrorWithCode {
  code?: unknown;
}

export interface DuplicateKeyPatternError {
  keyPattern?: Record<string, unknown>;
}

export const isDuplicateKeyError = (error: unknown): error is DuplicateKeyError =>
  typeof error === 'object' && error !== null && (error as ErrorWithCode).code === 11000;

export const duplicateKeyMessage = (error: DuplicateKeyPatternError): string => {
  if (error.keyPattern?.username) {
    return MESSAGES.usernameTaken;
  }
  return MESSAGES.emailTaken;
};

type LockoutFields = Pick<UserRecord, 'loginAttempts' | 'loginAttemptsResetAt'>;

export const lockoutRemainingMs = (user: LockoutFields, now = Date.now()): number => {
  if (user.loginAttemptsResetAt) {
    return Math.max(0, new Date(user.loginAttemptsResetAt).getTime() - now);
  }
  return 0;
};

export const failedLoginUpdate = (user: LockoutFields, now = Date.now()): LoginAttemptsUpdate => {
  let previousFailures: number;
  if (user.loginAttemptsResetAt) {
    previousFailures = 0;
  } else {
    previousFailures = user.loginAttempts ?? 0;
  }
  const loginAttempts = Math.min(previousFailures + 1, MAX_LOGIN_ATTEMPTS);
  const locked = loginAttempts >= MAX_LOGIN_ATTEMPTS;
  let loginAttemptsResetAt: Date | null;
  if (locked) {
    loginAttemptsResetAt = expiryDate(LOCKOUT_MS, now);
  } else {
    loginAttemptsResetAt = null;
  }
  return { loginAttempts, loginAttemptsResetAt };
};

export const clearedLoginAttempts = (): LoginAttemptsUpdate => ({ loginAttempts: 0, loginAttemptsResetAt: null });

const lockedMessage = (remainingMs: number): string => {
  const minutes = Math.ceil(remainingMs / 60_000);
  let suffix = 's';
  if (minutes === 1) {
    suffix = '';
  }
  return `Too many failed login attempts. Try again in ${minutes} minute${suffix}.`;
};

export const lockedException = (remainingMs: number): HttpException =>
  new HttpException(lockedMessage(remainingMs), HttpStatus.LOCKED);

const cookieOptions = (secure: boolean, path: string): CookieOptions => ({
  httpOnly: true,
  secure,
  sameSite: 'lax',
  path,
});

export const setAuthCookies = (res: Response, tokens: IssuedTokens, secure: boolean): Response =>
  res
    .cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken, {
      ...cookieOptions(secure, '/'),
      maxAge: tokens.accessTokenMaxAgeSeconds * 1000,
    })
    .cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
      ...cookieOptions(secure, REFRESH_TOKEN_PATH),
      maxAge: tokens.refreshTokenMaxAgeSeconds * 1000,
    });

export const clearAuthCookies = (res: Response, secure: boolean): Response =>
  res
    .clearCookie(ACCESS_TOKEN_COOKIE, cookieOptions(secure, '/'))
    .clearCookie(REFRESH_TOKEN_COOKIE, cookieOptions(secure, REFRESH_TOKEN_PATH));

export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

const emailLayout = (greeting: string, paragraph: string, buttonText: string, link: string, footnote: string): string => `
  <div style="font-family: Arial, sans-serif; max-width: 520px; margin: auto; color: #222">
    <p>${greeting}</p>
    <p>${paragraph}</p>
    <p><a href="${link}" style="display: inline-block; padding: 10px 18px; background: #1a73e8; color: #fff; text-decoration: none; border-radius: 4px">${buttonText}</a></p>
    <p style="font-size: 13px; color: #555">Or open this link: <br><a href="${link}">${link}</a></p>
    <p style="font-size: 13px; color: #555">${footnote}</p>
  </div>`;

export const verificationEmail = (to: string, fullName: string, link: string): MailMessage => ({
  to,
  subject: 'Verify your email address',
  text: `Hi ${fullName},\n\nPlease verify your email address by opening this link:\n${link}\n\nThe link expires in 24 hours. You need a verified email to make bookings.`,
  html: emailLayout(
    `Hi ${escapeHtml(fullName)},`,
    'Thanks for registering. Please verify your email address. You need a verified email to make bookings.',
    'Verify email',
    link,
    'The link expires in 24 hours. If you did not create an account, you can ignore this email.',
  ),
});

export const passwordResetEmail = (to: string, fullName: string, link: string): MailMessage => ({
  to,
  subject: 'Reset your password',
  text: `Hi ${fullName},\n\nTo reset your password, open this link:\n${link}\n\nThe link expires in 30 minutes and can be used once. If you did not ask for this, ignore this email.`,
  html: emailLayout(
    `Hi ${escapeHtml(fullName)},`,
    'We received a request to reset your password.',
    'Reset password',
    link,
    'The link expires in 30 minutes and can be used once. If you did not ask for this, you can ignore this email; your password will not change.',
  ),
});
