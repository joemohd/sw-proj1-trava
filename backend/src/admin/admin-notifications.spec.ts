import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { NotificationType } from '../database/schemas/notification.schema.js';
import { ProviderStatus } from '../database/schemas/provider.schema.js';
import { UserActivityStatus, UserRole } from '../database/schemas/user.schema.js';
import { AdminProviderType } from './dto/admin-accounts.dto.js';
import { AdminService } from './admin.service.js';

function sessionChain<T>(result: T) {
  const q = {
    session: vi.fn(() => q),
    select: vi.fn(() => q),
    lean: vi.fn(() => q),
    exec: vi.fn().mockResolvedValue(result),
  };
  return q;
}

describe('AdminService notifications (ACC-15, ACC-16, GEN-01)', () => {
  const admin = {
    id: new Types.ObjectId().toString(),
    role: UserRole.ADMIN,
    emailAddress: 'admin@trava.test',
    username: 'admin',
    sessionVersion: 0,
  };

  it('emits ACCOUNT_SUSPENDED and ACCOUNT_REACTIVATED notifications', async () => {
    const targetId = new Types.ObjectId();
    const targetUser = {
      _id: targetId,
      fullName: 'Sam Traveler',
      emailAddress: 'sam@trava.test',
      username: 'samt',
      role: UserRole.USER,
      status: UserActivityStatus.ACTIVE,
      isVerified: true,
      mustChangePassword: false,
      countryOfOriginId: new Types.ObjectId(),
      sessionVersion: 0,
    };

    const userModel = {
      findById: vi.fn(() => sessionChain(targetUser)),
      updateOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) })),
    };
    const emptyModel = {
      deleteMany: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ deletedCount: 0 }) })),
      find: vi.fn(() => sessionChain([])),
    };
    const connection = {
      transaction: vi.fn(async (fn: (session: unknown) => Promise<unknown>) => fn({})),
    };
    const notificationsService = {
      create: vi.fn().mockResolvedValue({}),
    };

    const service = new AdminService(
      userModel as never,
      emptyModel as never,
      emptyModel as never,
      connection as never,
      undefined,
      undefined,
      emptyModel as never,
      emptyModel as never,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      notificationsService as never,
    );

    await service.suspendAccount(admin as never, targetId.toString(), { reason: 'Abuse' });
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: targetId.toString(),
        type: NotificationType.ACCOUNT_SUSPENDED,
      }),
    );

    targetUser.status = UserActivityStatus.SUSPENDED;
    await service.reactivateAccount(admin as never, targetId.toString(), {});
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: targetId.toString(),
        type: NotificationType.ACCOUNT_REACTIVATED,
      }),
    );
  });

  it('emits PROVIDER_DEACTIVATED and PROVIDER_REACTIVATED notifications to moderator', async () => {
    const providerId = new Types.ObjectId();
    const moderatorId = new Types.ObjectId();
    const hotel = {
      _id: providerId,
      name: 'Cairo Grand',
      providerType: 'hotel',
      status: ProviderStatus.ACTIVE,
      moderatorId,
    };

    const hotelModel = {
      findById: vi.fn(() => sessionChain(hotel)),
      updateOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) })),
    };
    const userModel = {
      findById: vi.fn(() => sessionChain({ fullName: 'Mod Name', emailAddress: 'mod@trava.test' })),
    };
    const connection = {
      transaction: vi.fn(async (fn: (session: unknown) => Promise<unknown>) => fn({})),
    };
    const notificationsService = {
      create: vi.fn().mockResolvedValue({}),
    };

    const service = new AdminService(
      userModel as never,
      {} as never,
      {} as never,
      connection as never,
      undefined,
      undefined,
      undefined,
      hotelModel as never,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      notificationsService as never,
    );

    await service.deactivateProvider(admin as never, AdminProviderType.HOTEL, providerId.toString(), { reason: 'Audit' });
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: moderatorId.toString(),
        type: NotificationType.PROVIDER_DEACTIVATED,
      }),
    );

    hotel.status = ProviderStatus.DEACTIVATED;
    await service.reactivateProvider(admin as never, AdminProviderType.HOTEL, providerId.toString(), {});
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: moderatorId.toString(),
        type: NotificationType.PROVIDER_REACTIVATED,
      }),
    );
  });
});
