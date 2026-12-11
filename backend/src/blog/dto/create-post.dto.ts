import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PostStatus } from '../../database/schemas/blog-post.schema.js';
import {
  POST_MAX_TAGS,
  POST_TITLE_MAX_LENGTH,
  TAG_MAX_LENGTH,
} from '../blog.constants.js';

const EDITABLE_POST_STATUSES = [
  PostStatus.DRAFT,
  PostStatus.PUBLISHED,
] as const;
export type EditablePostStatus = (typeof EDITABLE_POST_STATUSES)[number];

interface TransformValueParams {
  value: unknown;
}

const trim = ({ value }: TransformValueParams) => {
  if (typeof value === 'string') {
    return value.trim();
  }
  return value;
};
const trimEach = ({ value }: TransformValueParams) => {
  if (!Array.isArray(value)) {
    return value;
  }
  return value.map((item) => {
    if (typeof item === 'string') {
      return item.trim();
    }
    return item;
  });
};

export class CreatePostDto {
  @ApiProperty({
    example: 'Three days in Cairo',
    maxLength: POST_TITLE_MAX_LENGTH,
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(POST_TITLE_MAX_LENGTH)
  title: string;

  @ApiProperty({ example: 'We started our trip at the Egyptian Museum...' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  body: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['egypt', 'museums'],
    maxItems: POST_MAX_TAGS,
    items: { type: 'string', minLength: 1, maxLength: TAG_MAX_LENGTH },
    description: `Up to ${POST_MAX_TAGS} tags, each at most ${TAG_MAX_LENGTH} characters. Stored in lowercase; duplicates are merged.`,
  })
  @IsOptional()
  @Transform(trimEach)
  @IsArray()
  @ArrayMaxSize(POST_MAX_TAGS)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(TAG_MAX_LENGTH, { each: true })
  tags?: string[];

  @ApiPropertyOptional({
    enum: EDITABLE_POST_STATUSES,
    default: PostStatus.DRAFT,
  })
  @IsOptional()
  @IsIn(EDITABLE_POST_STATUSES)
  status?: EditablePostStatus;
}
