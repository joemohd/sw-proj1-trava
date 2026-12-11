import type { Request } from 'express';
import type { Types } from 'mongoose';
import type { User, UserActivityStatus, UserRole } from '../database/schemas/user.schema.js';
import type { UserProfileDto } from './dto/auth-response.dto.js';

export interface UserRecord extends User {
  _id: Types.ObjectId;
}

export interface LoginAttemptsUpdate {
  loginAttempts: number;
  loginAttemptsResetAt: Date | null;
}

export interface JwtPayload {
  sub: string;
  role: UserRole;
  type: 'access';
  sessionVersion?: number;
  sessionId?: string;
}

export interface EmailVerificationPayload {
  sub: string;
  type: 'verify-email';
}

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  status: UserActivityStatus;
  isVerified: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export interface IssuedTokens {
  accessToken: string;
  accessTokenMaxAgeSeconds: number;
  refreshToken: string;
  refreshTokenMaxAgeSeconds: number;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface AuthSession {
  user: UserProfileDto;
  tokens: IssuedTokens;
}
