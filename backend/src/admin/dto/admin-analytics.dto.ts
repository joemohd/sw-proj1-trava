import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches } from 'class-validator';

const ISO_DATE_OR_DATETIME = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/;

// BON-01: query for GET /api/admin/analytics
export class AdminAnalyticsQueryDto {
  @ApiPropertyOptional({ description: 'Inclusive start date (YYYY-MM-DD or ISO-8601)', example: '2026-01-01' })
  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_OR_DATETIME, { message: 'from must be a valid YYYY-MM-DD date or ISO-8601 timestamp.' })
  from?: string;

  @ApiPropertyOptional({ description: 'Inclusive end date (YYYY-MM-DD or ISO-8601)', example: '2026-12-31' })
  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_OR_DATETIME, { message: 'to must be a valid YYYY-MM-DD date or ISO-8601 timestamp.' })
  to?: string;
}

export class ProviderAnalyticsRowDto {
  @ApiProperty({ example: '665f1c2e9b1e8a0012345678' })
  providerId: string;

  @ApiProperty({ example: 'EgyptAir' })
  name: string;

  @ApiPropertyOptional({ example: 'MS' })
  iataCode?: string;

  @ApiProperty({ example: 18 })
  bookingsCount: number;

  @ApiProperty({ description: 'Revenue in cents', example: 842000 })
  revenue: number;
}

export class AnalyticsSummaryDto {
  @ApiProperty({ example: 42 })
  totalBookings: number;

  @ApiProperty({ description: 'Total revenue in cents', example: 1920000 })
  totalRevenue: number;

  @ApiProperty({ example: 24 })
  flightBookings: number;

  @ApiProperty({ description: 'Flight revenue in cents', example: 1120000 })
  flightRevenue: number;

  @ApiProperty({ example: 18 })
  hotelBookings: number;

  @ApiProperty({ description: 'Hotel revenue in cents', example: 800000 })
  hotelRevenue: number;
}

export class AdminAnalyticsResponseDto {
  @ApiProperty({ type: String, nullable: true })
  from: string | null;

  @ApiProperty({ type: String, nullable: true })
  to: string | null;

  @ApiProperty({ type: AnalyticsSummaryDto })
  summary: AnalyticsSummaryDto;

  @ApiProperty({ type: [ProviderAnalyticsRowDto] })
  airlines: ProviderAnalyticsRowDto[];

  @ApiProperty({ type: [ProviderAnalyticsRowDto] })
  hotels: ProviderAnalyticsRowDto[];
}
