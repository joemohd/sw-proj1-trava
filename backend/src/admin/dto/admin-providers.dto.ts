import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Trim } from '../../auth/dto/trim.transform.js';
import { ProviderStatus } from '../../database/schemas/provider.schema.js';
import { AdminProviderType } from './admin-accounts.dto.js';

// ACC-13, ACC-15, FLT-01, HTL-01, GEN-05: query for GET /api/admin/providers
export class ListAdminProvidersQueryDto {
  @ApiPropertyOptional({ description: 'Page number (10 items per page)', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ enum: AdminProviderType, description: 'Filter by provider type (airline or hotel)' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase().replace(/s$/, '') : value))
  @IsEnum(AdminProviderType)
  type?: AdminProviderType;

  @ApiPropertyOptional({ enum: ProviderStatus, description: 'Filter by provider status (active or deactivated)' })
  @IsOptional()
  @IsEnum(ProviderStatus)
  status?: ProviderStatus;

  @ApiPropertyOptional({ description: 'Case-insensitive search by provider name or IATA code', maxLength: 100 })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AdminProviderModeratorDto {
  @ApiProperty({ example: '665f1c2e9b1e8a0012345671' })
  id: string;

  @ApiProperty({ example: 'Karim Nabil' })
  fullName: string;

  @ApiProperty({ example: 'moderator@example.com' })
  emailAddress: string;
}

export class AdminProviderItemDto {
  @ApiProperty({ example: '665f1c2e9b1e8a0012345678' })
  id: string;

  @ApiProperty({ enum: AdminProviderType })
  type: AdminProviderType;

  @ApiProperty({ example: 'EgyptAir' })
  name: string;

  @ApiProperty({ enum: ProviderStatus })
  status: ProviderStatus;

  @ApiProperty({ example: '665f1c2e9b1e8a0012345671' })
  moderatorId: string;

  @ApiProperty({ type: AdminProviderModeratorDto, nullable: true })
  moderator: AdminProviderModeratorDto | null;

  @ApiPropertyOptional({ example: 'MS' })
  iataCode?: string;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/...' })
  logoUrl?: string;

  @ApiPropertyOptional({ example: '12 Corniche El Nil' })
  address?: string;

  @ApiPropertyOptional({ example: 5 })
  starClass?: number;

  @ApiPropertyOptional({ example: '665f1c2e9b1e8a0012345670' })
  cityId?: string;

  @ApiPropertyOptional({ example: 4.5 })
  averageRating?: number;

  @ApiProperty({ nullable: true, type: Date })
  createdAt: Date | null;
}

export class AdminProvidersPageDto {
  @ApiProperty({ type: [AdminProviderItemDto] })
  items: AdminProviderItemDto[];

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  pageSize: number;

  @ApiProperty({ example: 1 })
  total: number;

  @ApiProperty({ example: 1 })
  totalPages: number;
}
