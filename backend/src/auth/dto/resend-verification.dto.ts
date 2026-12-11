import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, MaxLength } from 'class-validator';
import { Trim } from './trim.transform.js';

export class ResendVerificationDto {
  @ApiProperty()
  @Trim()
  @IsEmail()
  @MaxLength(254)
  emailAddress: string;
}
