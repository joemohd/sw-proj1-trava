import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { BlogPost } from '../database/schemas/blog-post.schema.js';
import { Comment } from '../database/schemas/comment.schema.js';
import { User, UserActivityStatus, UserRole } from '../database/schemas/user.schema.js';
import { PAGE_SIZE } from './blog.constants.js';
import {
  DELETED_USER_NAME,
  findPublicPost,
  pageInfo,
  toObjectIdOr404,
} from './blog.helpers.js';
import type {
  CommentResponseDto,
  CommentsPageDto,
} from './dto/post-response.dto.js';

interface CommentAuthorRecord {
  _id: Types.ObjectId;
  fullName: string;
  status: UserActivityStatus;
}

interface CommentRecord {
  _id: Types.ObjectId;
  postId: Types.ObjectId;
  text: string;
  userId: CommentAuthorRecord | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CommentViewer {
  id?: string;
  role?: UserRole;
}

@Injectable()
export class CommentsService {
  constructor(
    @InjectModel(Comment.name) private readonly commentModel: Model<Comment>,
    @InjectModel(BlogPost.name) private readonly postModel: Model<BlogPost>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  async addComment(
    postId: string,
    userId: string,
    text: string,
  ): Promise<CommentResponseDto> {
    const post = await findPublicPost(this.postModel, this.userModel, postId);
    const created = await this.commentModel.create({
      postId: post._id,
      userId: new Types.ObjectId(userId),
      text,
    });
    return this.getComment(created._id);
  }

  async listForPost(
    postId: Types.ObjectId,
    page: number,
    viewer?: CommentViewer,
  ): Promise<CommentsPageDto> {
    const filter: Record<string, unknown> = { postId };
    if (viewer?.role === UserRole.ADMIN) {
      // Admins can view hidden comments (GEN-10)
    } else if (viewer?.id && isValidObjectId(viewer.id)) {
      filter.$or = [
        { isHidden: { $ne: true } },
        { userId: new Types.ObjectId(viewer.id) },
      ];
    } else {
      filter.isHidden = { $ne: true };
    }
    const [total, comments] = await Promise.all([
      this.commentModel.countDocuments(filter).exec(),
      this.commentModel
        .find(filter)
        .sort({ createdAt: 1, _id: 1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .populate('userId', 'fullName status')
        .lean<CommentRecord[]>()
        .exec(),
    ]);
    return { items: comments.map(toCommentResponse), ...pageInfo(page, total) };
  }

  async updateComment(
    commentId: string,
    userId: string,
    text: string,
  ): Promise<CommentResponseDto> {
    const comment = await this.findOwnedComment(commentId, userId);
    comment.text = text;
    await comment.save();
    return this.getComment(comment._id);
  }

  async deleteComment(commentId: string, userId: string): Promise<void> {
    const comment = await this.findOwnedComment(commentId, userId);
    await comment.deleteOne();
  }

  private async findOwnedComment(commentId: string, userId: string) {
    const id = toObjectIdOr404(commentId, 'Comment');
    const comment = await this.commentModel.findById(id).exec();
    if (!comment) {
      throw new NotFoundException('Comment not found.');
    }
    if (comment.userId.toString() !== userId) {
      throw new ForbiddenException('You can only change your own comments.');
    }
    return comment;
  }

  private async getComment(id: Types.ObjectId): Promise<CommentResponseDto> {
    const comment = await this.commentModel
      .findById(id)
      .populate('userId', 'fullName status')
      .lean<CommentRecord>()
      .exec();
    if (!comment) {
      throw new NotFoundException('Comment not found.');
    }
    return toCommentResponse(comment);
  }
}

function toCommentResponse(comment: CommentRecord): CommentResponseDto {
  const author = comment.userId;
  let authorSummary: CommentResponseDto['author'];
  if (!author || author.status === UserActivityStatus.INACTIVE) {
    authorSummary = { id: null, name: DELETED_USER_NAME };
  } else {
    authorSummary = { id: author._id.toString(), name: author.fullName };
  }
  return {
    id: comment._id.toString(),
    postId: comment.postId.toString(),
    text: comment.text,
    author: authorSummary,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
  };
}
