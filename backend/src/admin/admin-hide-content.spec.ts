import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { AdminAction, AuditTargetType } from '../database/schemas/audit-log.schema.js';
import { PostStatus } from '../database/schemas/blog-post.schema.js';
import { ModeratedContentType, ReportStatus } from '../database/schemas/report.schema.js';
import { UserRole } from '../database/schemas/user.schema.js';
import { AdminModerationService } from './admin-moderation.service.js';

describe('AdminModerationService.hideContent (GEN-10, GEN-07)', () => {
  it('hides target post directly, resolves open reports as hidden, and writes audit log', async () => {
    const adminId = new Types.ObjectId();
    const postId = new Types.ObjectId();

    const postModel = {
      findOneAndUpdate: vi.fn(() => ({
        lean: () => ({
          exec: vi.fn().mockResolvedValue({ _id: postId, isHidden: true }),
        }),
      })),
    };
    const reportModel = {
      updateMany: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) })),
    };
    const auditLogModel = {
      create: vi.fn().mockResolvedValue([{}]),
    };
    const connection = {
      transaction: vi.fn(async (fn: (session: unknown) => Promise<void>) => fn({})),
    };

    const service = new AdminModerationService(
      auditLogModel as never,
      reportModel as never,
      {} as never,
      postModel as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      connection as never,
    );

    const result = await service.hideContent(
      { id: adminId.toString(), role: UserRole.ADMIN } as never,
      ModeratedContentType.POST,
      postId.toString(),
      'Policy violation',
    );

    expect(result.hidden).toBe(true);
    expect(postModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: postId },
      { $set: { status: PostStatus.ARCHIVED } },
      expect.any(Object),
    );
    expect(reportModel.updateMany).toHaveBeenCalledWith(
      { targetType: ModeratedContentType.POST, targetId: postId, status: ReportStatus.OPEN },
      expect.objectContaining({
        $set: expect.objectContaining({ status: ReportStatus.HIDDEN }),
      }),
      expect.any(Object),
    );
    expect(auditLogModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          adminId,
          action: AdminAction.HIDE_CONTENT,
          targetType: AuditTargetType.POST,
          targetId: postId,
          reason: 'Policy violation',
        }),
      ],
      expect.any(Object),
    );
  });
});
