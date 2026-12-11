import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../../database/schemas/user.schema.js';

export class UserProfileDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  fullName: string;

  @ApiProperty()
  emailAddress: string;

  @ApiProperty()
  username: string;

  @ApiProperty({ enum: UserRole })
  role: UserRole;

  @ApiProperty({ description: 'ACC-02: bookings require a verified email' })
  isVerified: boolean;
}

export class RegisterResponseDto {
  @ApiProperty({ type: UserProfileDto })
  user: UserProfileDto;
}

export class LoginResponseDto {
  @ApiProperty({ type: UserProfileDto })
  user: UserProfileDto;
}

export class CountryOptionDto {
  @ApiProperty({ description: 'Send this as countryOfOriginId when registering' })
  id: string;

  @ApiProperty({ example: 'EG', description: 'ISO 3166-1 alpha-2 code' })
  code: string;

  @ApiProperty({ example: 'Egypt' })
  name: string;
}

export class MessageResponseDto {
  @ApiProperty()
  message: string;
}
