import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { User, UserActivityStatus, UserRole } from '../../database/schemas/user.schema.js';
import authConfig from '../auth.config.js';
import { ACCESS_TOKEN_COOKIE, blockedStatusMessage, expiryDate, isBlocked, MESSAGES } from '../auth.helper.js';
import type { AuthenticatedRequest, JwtPayload } from '../auth.types.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { RefreshToken } from '../schemas/refresh-token.schema.js';

interface UserAuthFields {
  _id: Types.ObjectId;
  role: UserRole;
  status: UserActivityStatus;
  isVerified: boolean;
  mustChangePassword?: boolean;
  sessionVersion?: number;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @Optional() @InjectModel(RefreshToken.name) private readonly refreshTokenModel?: Model<RefreshToken>,
    @Optional() @Inject(authConfig.KEY) private readonly config?: ConfigType<typeof authConfig>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractToken(request);
    if (!token) {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Missing access token.');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Invalid or expired access token.');
    }

    if (payload?.type !== 'access' || !isValidObjectId(payload.sub)) {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Invalid access token.');
    }

    const user = await this.userModel
      .findById(payload.sub)
      .select('role status isVerified mustChangePassword sessionVersion')
      .lean<UserAuthFields>()
      .exec();

    if (!user) {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException('Account no longer exists.');
    }
    if (isBlocked(user.status)) {
      if (isPublic) {
        return true;
      }
      throw new ForbiddenException(blockedStatusMessage(user.status));
    }
    if ((payload.sessionVersion ?? 0) !== (user.sessionVersion ?? 0)) {
      if (isPublic) {
        return true;
      }
      throw new UnauthorizedException(MESSAGES.sessionExpired);
    }
    if (user.mustChangePassword) {
      if (isPublic) {
        return true;
      }
      throw new ForbiddenException({ message: MESSAGES.passwordChangeRequired, mustChangePassword: true });
    }

    if (payload.sessionId && isValidObjectId(payload.sessionId) && this.refreshTokenModel) {
      const idleSeconds = this.config?.refreshTokenIdleSeconds ?? 1800;
      await this.refreshTokenModel
        .updateOne(
          { _id: new Types.ObjectId(payload.sessionId), userId: user._id, expiresAt: { $gt: new Date() } },
          { $set: { expiresAt: expiryDate(idleSeconds * 1000) } },
        )
        .exec();
    }

    request.user = {
      id: user._id.toString(),
      role: user.role,
      status: user.status,
      isVerified: user.isVerified,
    };
    return true;
  }

  private extractToken(request: AuthenticatedRequest): string | undefined {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const token = cookies?.[ACCESS_TOKEN_COOKIE];
    if (typeof token === 'string' && token) {
      return token;
    }
    return undefined;
  }
}
