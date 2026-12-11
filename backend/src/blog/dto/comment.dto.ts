import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { COMMENT_MAX_LENGTH } from '../blog.constants.js';

interface TransformValueParams {
  value: unknown;
}

const trim = ({ value }: TransformValueParams) => {
  if (typeof value === 'string') {
    return value.trim();
  }
  return value;
};

export class CommentDto {
  @ApiProperty({
    example: 'Great tips, thanks!',
    minLength: 1,
    maxLength: COMMENT_MAX_LENGTH,
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COMMENT_MAX_LENGTH)
  text: string;
}
