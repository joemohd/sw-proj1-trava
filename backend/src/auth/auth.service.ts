import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Country } from '../database/schemas/country.schema.js';
import { PasswordResetToken } from '../database/schemas/password-reset-token.schema.js';
import { User, UserRole } from '../database/schemas/user.schema.js';
import authConfig from './auth.config.js';
import {
  accessTokenPayload,
  blockedStatusMessage,
  buildFrontendLink,
  clearedLoginAttempts,
  duplicateKeyMessage,
  EMAIL_VERIFICATION_TTL_SECONDS,
  emailVerificationPayload,
  expiryDate,
  failedLoginUpdate,
  generateToken,
  hashPassword,
  hashToken,
  isBlocked,
  isDuplicateKeyError,
  isExpired,
  LOCKOUT_MS,
  lockedException,
  lockoutRemainingMs,
  MESSAGES,
  normalizeEmail,
  normalizeUsername,
  PASSWORD_RESET_TTL_MS,
  passwordMatches,
  passwordResetEmail,
  toProfile,
  VERIFICATION_RESEND_COOLDOWN_MS,
  verificationEmail,
} from './auth.helper.js';
import type { AuthenticatedUser, AuthSession, EmailVerificationPayload, UserRecord } from './auth.types.js';
import { CountryOptionDto, MessageResponseDto, RegisterResponseDto, UserProfileDto } from './dto/auth-response.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { ResendVerificationDto } from './dto/resend-verification.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { VerifyEmailQueryDto } from './dto/verify-email.dto.js';
import { MailService } from './mail.service.js';
import { RefreshToken } from './schemas/refresh-token.schema.js';

interface CountryRecord {
  _id: Types.ObjectId;
  code: string;
  name: string;
}

@Injectable()
export class AuthService {
  private readonly dummyPasswordHash = hashPassword(generateToken());
  private readonly lastVerificationResend = new Map<string, number>();

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Country.name) private readonly countryModel: Model<Country>,
    @InjectModel(PasswordResetToken.name) private readonly passwordResetTokenModel: Model<PasswordResetToken>,
    @InjectModel(RefreshToken.name) private readonly refreshTokenModel: Model<RefreshToken>,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    @Inject(authConfig.KEY) private readonly config: ConfigType<typeof authConfig>,
  ) {}

  async register(dto: RegisterDto): Promise<RegisterResponseDto> {
    const emailAddress = normalizeEmail(dto.emailAddress);
    const username = normalizeUsername(dto.username);
    const [emailTaken, usernameTaken, countryExists] = await Promise.all([
      this.userModel.exists({ emailAddress }).exec(),
      this.userModel.exists({ username }).exec(),
      this.countryModel.exists({ _id: dto.countryOfOriginId }).exec(),
    ]);
    if (emailTaken) {
      throw new ConflictException(MESSAGES.emailTaken);
    }
    if (usernameTaken) {
      throw new ConflictException(MESSAGES.usernameTaken);
    }
    if (!countryExists) {
      throw new BadRequestException(MESSAGES.unknownCountry);
    }

    const user = await this.createUser({
      fullName: dto.fullName.trim(),
      emailAddress,
      username,
      passwordHash: await hashPassword(dto.password),
      phoneNumber: dto.phoneNumber,
      countryOfOriginId: new Types.ObjectId(dto.countryOfOriginId),
      role: UserRole.USER,
      termsAcceptedAt: new Date(),
    });

    // A failed email doesn't undo the registration; MailService logs the error
    await this.sendVerificationEmail(user, dto.next);

    return { user: toProfile(user) };
  }

  async resendVerification(dto: ResendVerificationDto, now = Date.now()): Promise<MessageResponseDto> {
    const user = await this.userModel
      .findOne({ emailAddress: normalizeEmail(dto.emailAddress) })
      .lean<UserRecord>()
      .exec();

    if (user && !user.isVerified && !isBlocked(user.status)) {
      const key = user._id.toString();
      const lastSentAt = this.lastVerificationResend.get(key) ?? 0;
      if (now - lastSentAt >= VERIFICATION_RESEND_COOLDOWN_MS) {
        this.lastVerificationResend.set(key, now);
        await this.sendVerificationEmail(user, dto.next);
      }
    }

    return { message: MESSAGES.verificationResent };
  }

  async verifyEmail(query: VerifyEmailQueryDto): Promise<MessageResponseDto> {
    const payload = await this.jwtService.verifyAsync<EmailVerificationPayload>(query.token).catch(() => null);
    if (payload?.type !== 'verify-email' || !isValidObjectId(payload.sub)) {
      throw new BadRequestException(MESSAGES.invalidVerificationLink);
    }

    const updated = await this.updateUser(payload.sub, { isVerified: true });
    if (!updated) {
      throw new BadRequestException(MESSAGES.invalidVerificationLink);
    }

    return { message: MESSAGES.emailVerified };
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const user = await this.userModel
      .findOne({ emailAddress: normalizeEmail(dto.emailAddress) })
      .select('+passwordHash')
      .lean<UserRecord>()
      .exec();

    if (!user?.passwordHash) {
      await passwordMatches(dto.password, await this.dummyPasswordHash);
      throw new UnauthorizedException(MESSAGES.invalidCredentials);
    }

    const lockRemaining = lockoutRemainingMs(user);
    if (lockRemaining > 0) {
      throw lockedException(lockRemaining);
    }

    if (!(await passwordMatches(dto.password, user.passwordHash))) {
      const update = failedLoginUpdate(user);
      await this.updateUser(user._id, update);
      if (update.loginAttemptsResetAt) {
        throw lockedException(LOCKOUT_MS);
      }
      throw new UnauthorizedException(MESSAGES.invalidCredentials);
    }

    if (isBlocked(user.status)) {
      throw new ForbiddenException(blockedStatusMessage(user.status));
    }

    await this.updateUser(user._id, clearedLoginAttempts());

    if (user.mustChangePassword) {
      if (!dto.newPassword) {
        throw new ForbiddenException({ message: MESSAGES.passwordChangeRequired, mustChangePassword: true });
      }
      if (await passwordMatches(dto.newPassword, user.passwordHash)) {
        throw new BadRequestException(MESSAGES.samePassword);
      }

      await this.updateUser(user._id, {
        passwordHash: await hashPassword(dto.newPassword),
        mustChangePassword: false,
      });
      await this.revokeSessions(user._id);
    }

    return this.createSession(user);
  }

  async refresh(refreshToken: string | undefined): Promise<AuthSession> {
    if (!refreshToken) {
      throw new UnauthorizedException(MESSAGES.sessionExpired);
    }
    const session = await this.refreshTokenModel.findOneAndDelete({ tokenHash: hashToken(refreshToken) }).lean().exec();
    if (!session || isExpired(session.expiresAt)) {
      throw new UnauthorizedException(MESSAGES.sessionExpired);
    }

    const user = await this.userModel.findById(session.userId).lean<UserRecord>().exec();
    if (!user) {
      throw new UnauthorizedException(MESSAGES.sessionExpired);
    }
    if (isBlocked(user.status)) {
      await this.revokeSessions(user._id);
      throw new ForbiddenException(blockedStatusMessage(user.status));
    }
    if (user.mustChangePassword) {
      await this.revokeSessions(user._id);
      throw new ForbiddenException({ message: MESSAGES.passwordChangeRequired, mustChangePassword: true });
    }

    return this.createSession(user);
  }

  async logout(refreshToken: string | undefined): Promise<MessageResponseDto> {
    if (refreshToken) {
      await this.refreshTokenModel.deleteOne({ tokenHash: hashToken(refreshToken) }).exec();
    }
    return { message: MESSAGES.loggedOut };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<MessageResponseDto> {
    const user = await this.userModel
      .findOne({ emailAddress: normalizeEmail(dto.emailAddress) })
      .lean<UserRecord>()
      .exec();

    if (user && !isBlocked(user.status)) {
      const token = generateToken();
      await this.passwordResetTokenModel
        .updateOne(
          { userId: user._id },
          { $set: { tokenHash: hashToken(token), expiresAt: expiryDate(PASSWORD_RESET_TTL_MS) } },
          { upsert: true },
        )
        .exec();

      const resetLink = buildFrontendLink(this.config.frontendUrl, 'reset-password', token);
      await this.mailService.send(passwordResetEmail(user.emailAddress, user.fullName, resetLink));
    }

    return { message: MESSAGES.forgotPassword };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<MessageResponseDto> {
    const resetToken = await this.passwordResetTokenModel
      .findOneAndDelete({ tokenHash: hashToken(dto.token) })
      .lean()
      .exec();
    if (!resetToken || isExpired(resetToken.expiresAt)) {
      throw new BadRequestException(MESSAGES.invalidResetLink);
    }

    const { matchedCount } = await this.userModel.updateOne(
      { _id: resetToken.userId },
      {
        $set: {
          passwordHash: await hashPassword(dto.newPassword),
          mustChangePassword: false,
          ...clearedLoginAttempts(),
        },
        $inc: { sessionVersion: 1 },
      },
    ).exec();
    if (!matchedCount) throw new BadRequestException(MESSAGES.invalidResetLink);

    await this.revokeSessions(resetToken.userId);
    return { message: MESSAGES.passwordReset };
  }

  async changePassword(
    user: AuthenticatedUser,
    dto: ChangePasswordDto,
    currentRefreshToken: string | undefined,
  ): Promise<MessageResponseDto> {
    const record = await this.userModel.findById(user.id).select('+passwordHash').lean<UserRecord>().exec();
    if (!record?.passwordHash) {
      throw new UnauthorizedException(MESSAGES.sessionExpired);
    }

    if (!(await passwordMatches(dto.currentPassword, record.passwordHash))) {
      throw new BadRequestException(MESSAGES.wrongCurrentPassword);
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(MESSAGES.samePassword);
    }

    await this.updateUser(record._id, {
      passwordHash: await hashPassword(dto.newPassword),
      mustChangePassword: false,
    });
    await this.revokeSessions(record._id, currentRefreshToken);
    return { message: MESSAGES.passwordChanged };
  }

  async countries(): Promise<CountryOptionDto[]> {
    const records = await this.countryModel
      .find()
      .select('code name')
      .sort({ name: 1 })
      .lean<CountryRecord[]>()
      .exec();
    return records.map((country) => ({ id: country._id.toString(), code: country.code, name: country.name }));
  }

  async me(user: AuthenticatedUser): Promise<UserProfileDto> {
    const record = await this.userModel.findById(user.id).lean<UserRecord>().exec();
    if (!record) {
      throw new UnauthorizedException(MESSAGES.sessionExpired);
    }
    return toProfile(record);
  }

  /* ---------------------------------------------------------------- */
  /* Database helpers                                                 */
  /* ---------------------------------------------------------------- */

  /** Emails a 24-hour verification link (ACC-02). Returns whether the SMTP server accepted it. */
  private async sendVerificationEmail(user: UserRecord, next?: string): Promise<boolean> {
    const verificationToken = await this.jwtService.signAsync(emailVerificationPayload(user._id), {
      expiresIn: EMAIL_VERIFICATION_TTL_SECONDS,
    });
    const verificationLink = new URL(buildFrontendLink(this.config.frontendUrl, 'verify-email', verificationToken));
    if (next) verificationLink.searchParams.set('next', next);
    return this.mailService.send(verificationEmail(user.emailAddress, user.fullName, verificationLink.toString()));
  }

  private async createUser(fields: Partial<User>): Promise<UserRecord> {
    try {
      const document = await this.userModel.create(fields);
      return document.toObject<UserRecord>();
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(duplicateKeyMessage(error));
      }
      throw error;
    }
  }

  private async updateUser(userId: Types.ObjectId | string, fields: Partial<User>): Promise<boolean> {
    const result = await this.userModel.updateOne({ _id: userId }, { $set: fields }).exec();
    return result.matchedCount > 0;
  }

  private async createSession(user: UserRecord): Promise<AuthSession> {
    const sessionId = new Types.ObjectId();
    const refreshToken = generateToken();
    const [accessToken] = await Promise.all([
      this.jwtService.signAsync(accessTokenPayload(user._id, user.role, user.sessionVersion, sessionId)),
      this.refreshTokenModel.create({
        _id: sessionId,
        userId: user._id,
        tokenHash: hashToken(refreshToken),
        expiresAt: expiryDate(this.config.refreshTokenIdleSeconds * 1000),
      }),
    ]);

    return {
      user: toProfile(user),
      tokens: {
        accessToken,
        accessTokenMaxAgeSeconds: this.config.jwtExpiresInSeconds,
        refreshToken,
        refreshTokenMaxAgeSeconds: Math.max(this.config.refreshTokenIdleSeconds, 7 * 24 * 60 * 60),
      },
    };
  }

  private async revokeSessions(userId: Types.ObjectId, keepToken?: string): Promise<number> {
    const result = await this.refreshTokenModel
      .deleteMany({ userId, ...(keepToken && { tokenHash: { $ne: hashToken(keepToken) } }) })
      .exec();
    return result.deletedCount;
  }
}
