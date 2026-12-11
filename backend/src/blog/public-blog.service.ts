import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, PipelineStage, Types } from 'mongoose';
import {
  BlogPost,
  PostLike,
  PostStatus,
  Tag,
} from '../database/schemas/blog-post.schema.js';
import { Comment } from '../database/schemas/comment.schema.js';
import {
  Itinerary,
  ItineraryVisibility,
} from '../database/schemas/itinerary.schema.js';
import { User, UserActivityStatus } from '../database/schemas/user.schema.js';
import { PAGE_SIZE } from './blog.constants.js';
import {
  escapeRegex,
  excerpt,
  findPublicPost,
  pageInfo,
  toImages,
  toObjectIdOr404,
} from './blog.helpers.js';
import { CommentsService, type CommentViewer } from './comments.service.js';
import type {
  AuthorPageDto,
  PublicPostDto,
  PublicPostsPageDto,
  PublicPostSummaryDto,
} from './dto/post-response.dto.js';

export interface ListPublishedOptions {
  page: number;
  q?: string;
  tag?: string;
  authorId?: Types.ObjectId;
}

interface AggregatedTag {
  name: string;
}

interface AggregatedAuthor {
  _id: Types.ObjectId;
  fullName: string;
}

interface AggregatedPost {
  _id: Types.ObjectId;
  title: string;
  body: string;
  createdAt: Date;
  tags: AggregatedTag[];
  author: AggregatedAuthor;
  likeCount: number;
  commentCount: number;
}

interface LeanTagId {
  _id: Types.ObjectId;
}

interface AggregationCount {
  n: number;
}

interface PublishedPostsFacetResult {
  items: AggregatedPost[];
  total: AggregationCount[];
}

interface LeanTagName {
  _id: Types.ObjectId;
  name: string;
}

interface LeanPublicItinerarySummary {
  _id: Types.ObjectId;
  title: string;
  startDate: Date;
}

interface PostTimestamps {
  createdAt: Date;
  updatedAt: Date;
}

interface LeanAuthorProfile {
  _id: Types.ObjectId;
  fullName: string;
  username: string;
  status: UserActivityStatus;
  createdAt: Date;
}

interface LeanAuthorItinerary {
  _id: Types.ObjectId;
  title: string;
  startDate: Date;
  days: unknown[];
}

@Injectable()
export class PublicBlogService {
  constructor(
    @InjectModel(BlogPost.name) private readonly postModel: Model<BlogPost>,
    @InjectModel(Tag.name) private readonly tagModel: Model<Tag>,
    @InjectModel(PostLike.name) private readonly likeModel: Model<PostLike>,
    @InjectModel(Comment.name) private readonly commentModel: Model<Comment>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Itinerary.name)
    private readonly itineraryModel: Model<Itinerary>,
    private readonly commentsService: CommentsService,
  ) {}

  async listPublished(
    options: ListPublishedOptions,
  ): Promise<PublicPostsPageDto> {
    const match: Record<string, unknown> = { status: PostStatus.PUBLISHED };
    if (options.authorId) {
      match.userId = options.authorId;
    }

    if (options.tag) {
      const tag = await this.tagModel
        .findOne({ name: options.tag.toLowerCase() })
        .select('_id')
        .lean<LeanTagId>()
        .exec();
      if (!tag) {
        return { items: [], ...pageInfo(options.page, 0) };
      }
      match.tagIds = tag._id;
    }

    const pipeline: PipelineStage[] = [
      { $match: match },
      {
        $lookup: {
          from: this.userModel.collection.name,
          localField: 'userId',
          foreignField: '_id',
          as: 'author',
          pipeline: [{ $project: { fullName: 1, status: 1 } }],
        },
      },
      { $unwind: '$author' },
      { $match: { 'author.status': { $ne: UserActivityStatus.INACTIVE } } },
      {
        $lookup: {
          from: this.tagModel.collection.name,
          localField: 'tagIds',
          foreignField: '_id',
          as: 'tags',
          pipeline: [{ $project: { name: 1 } }],
        },
      },
    ];

    if (options.q) {
      const keyword = new RegExp(escapeRegex(options.q), 'i');
      pipeline.push({
        $match: {
          $or: [
            { title: keyword },
            { 'tags.name': keyword },
            { 'author.fullName': keyword },
          ],
        },
      });
    }

    let sortStage: Record<string, 1 | -1>;
    if (options.q) {
      sortStage = { score: -1, createdAt: -1, _id: -1 };
    } else {
      sortStage = { createdAt: -1, _id: -1 };
    }

    pipeline.push(
      {
        $lookup: {
          from: this.likeModel.collection.name,
          localField: '_id',
          foreignField: 'postId',
          as: 'likeStats',
          pipeline: [{ $count: 'n' }],
        },
      },
      {
        $lookup: {
          from: this.commentModel.collection.name,
          localField: '_id',
          foreignField: 'postId',
          as: 'commentStats',
          pipeline: [
            { $match: { isHidden: { $ne: true } } },
            { $count: 'n' },
          ],
        },
      },
      {
        $addFields: {
          likeCount: { $ifNull: [{ $first: '$likeStats.n' }, 0] },
          commentCount: { $ifNull: [{ $first: '$commentStats.n' }, 0] },
        },
      },
      { $addFields: { score: { $add: ['$likeCount', '$commentCount'] } } },
      {
        $sort: sortStage,
      },
      {
        $facet: {
          items: [
            { $skip: (options.page - 1) * PAGE_SIZE },
            { $limit: PAGE_SIZE },
          ],
          total: [{ $count: 'n' }],
        },
      },
    );

    const [result] = await this.postModel
      .aggregate<PublishedPostsFacetResult>(pipeline)
      .exec();
    const total = result?.total[0]?.n ?? 0;

    return {
      items: (result?.items ?? []).map(toPublicSummary),
      ...pageInfo(options.page, total),
    };
  }

  async getPublicPost(
    postId: string,
    commentsPage: number,
    viewer?: CommentViewer,
  ): Promise<PublicPostDto> {
    const post = await findPublicPost(this.postModel, this.userModel, postId);

    let itineraryPromise: Promise<LeanPublicItinerarySummary | null>;
    if (post.itineraryId) {
      itineraryPromise = this.itineraryModel
        .findOne({
          _id: post.itineraryId,
          visibility: ItineraryVisibility.PUBLIC,
        })
        .select('title startDate')
        .lean<LeanPublicItinerarySummary>()
        .exec();
    } else {
      itineraryPromise = Promise.resolve(null);
    }

    let likedPromise: Promise<unknown>;
    if (viewer?.id && isValidObjectId(viewer.id)) {
      likedPromise = this.likeModel
        .exists({ postId: post._id, userId: new Types.ObjectId(viewer.id) })
        .exec();
    } else {
      likedPromise = Promise.resolve(null);
    }

    const [author, tags, likeCount, likedDoc, comments, itinerary] = await Promise.all([
      this.userModel
        .findById(post.userId)
        .select('fullName')
        .lean<AggregatedAuthor>()
        .exec(),
      this.tagModel
        .find({ _id: { $in: post.tagIds } })
        .select('name')
        .lean<LeanTagName[]>()
        .exec(),
      this.likeModel.countDocuments({ postId: post._id }).exec(),
      likedPromise,
      this.commentsService.listForPost(post._id, commentsPage, viewer),
      itineraryPromise,
    ]);

    const nameById = new Map(tags.map((tag) => [tag._id.toString(), tag.name]));
    const timestamps = post as unknown as PostTimestamps;
    let itineraryDto: PublicPostDto['itinerary'] = null;
    if (itinerary) {
      itineraryDto = {
        id: itinerary._id.toString(),
        title: itinerary.title,
        startDate: itinerary.startDate,
      };
    }

    return {
      id: post._id.toString(),
      title: post.title,
      body: post.body,
      tags: post.tagIds
        .map((id) => nameById.get(id.toString()))
        .filter((name): name is string => !!name),
      images: toImages(post.imageUrls),
      author: { id: post.userId.toString(), name: author?.fullName ?? '' },
      createdAt: timestamps.createdAt,
      updatedAt: timestamps.updatedAt,
      likeCount,
      liked: Boolean(likedDoc),
      comments,
      itinerary: itineraryDto,
    };
  }

  async getAuthorPage(
    authorId: string,
    postsPage: number,
    itinerariesPage: number,
  ): Promise<AuthorPageDto> {
    const id = toObjectIdOr404(authorId, 'Author');
    const author = await this.userModel
      .findById(id)
      .select('fullName username status createdAt')
      .lean<LeanAuthorProfile>()
      .exec();
    if (!author || author.status === UserActivityStatus.INACTIVE) {
      throw new NotFoundException('Author not found.');
    }

    const itineraryFilter = {
      userId: id,
      visibility: ItineraryVisibility.PUBLIC,
    };
    const [posts, itineraryTotal, itineraries] = await Promise.all([
      this.listPublished({ page: postsPage, authorId: id }),
      this.itineraryModel.countDocuments(itineraryFilter).exec(),
      this.itineraryModel
        .find(itineraryFilter)
        .sort({ updatedAt: -1 })
        .skip((itinerariesPage - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .select('title startDate days')
        .lean<LeanAuthorItinerary[]>()
        .exec(),
    ]);

    return {
      id: author._id.toString(),
      name: author.fullName,
      username: author.username,
      joinedAt: author.createdAt,
      posts,
      itineraries: {
        items: itineraries.map((itinerary) => ({
          id: itinerary._id.toString(),
          title: itinerary.title,
          startDate: itinerary.startDate,
          dayCount: itinerary.days?.length ?? 0,
        })),
        ...pageInfo(itinerariesPage, itineraryTotal),
      },
    };
  }
}

function toPublicSummary(post: AggregatedPost): PublicPostSummaryDto {
  return {
    id: post._id.toString(),
    title: post.title,
    excerpt: excerpt(post.body),
    tags: post.tags.map((tag) => tag.name),
    author: { id: post.author._id.toString(), name: post.author.fullName },
    likeCount: post.likeCount,
    commentCount: post.commentCount,
    createdAt: post.createdAt,
  };
}
