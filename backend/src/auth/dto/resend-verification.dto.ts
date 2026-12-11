import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Trim } from './trim.transform.js';

export class ResendVerificationDto {
  @ApiProperty()
  @Trim()
  @IsEmail()
  @MaxLength(254)
  emailAddress: string;

  @ApiPropertyOptional({ description: 'Same-site destination after verification.' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Matches(/^\/(?![\/\\])[^\\\x00-\x1f\x7f]*$/u)
  next?: string;
}
