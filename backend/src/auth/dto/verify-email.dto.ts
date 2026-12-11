import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class VerifyEmailQueryDto {
  @ApiProperty({ description: 'The token from the verification email link' })
  @IsString()
  @IsNotEmpty()
  token: string;
}
