import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsMongoId, IsOptional, Min } from 'class-validator';
import { FavouriteType } from '../../database/schemas/favourite.schema.js';

// BON-02: add a hotel or public itinerary to favourites
export class AddFavouriteDto {
  @ApiProperty({ enum: FavouriteType, example: FavouriteType.HOTEL })
  @IsEnum(FavouriteType)
  itemType: FavouriteType;

  @ApiProperty({ example: '66f1a2b3c4d5e6f7a8b9c0d1' })
  @IsMongoId()
  itemId: string;
}

// BON-02, GEN-05: paginated favourites query (10 per page)
export class ListFavouritesQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ enum: FavouriteType })
  @IsOptional()
  @IsEnum(FavouriteType)
  itemType?: FavouriteType;
}

// BON-02: route params for checking or removing a favourite
export class FavouriteParamDto {
  @ApiProperty({ enum: FavouriteType })
  @IsEnum(FavouriteType)
  itemType: FavouriteType;

  @ApiProperty({ example: '66f1a2b3c4d5e6f7a8b9c0d1' })
  @IsMongoId()
  itemId: string;
}

export class FavouriteHotelSummaryDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  address?: string;

  @ApiProperty()
  starClass: number;

  @ApiProperty()
  averageRating: number;

  @ApiPropertyOptional()
  imageUrl?: string | null;

  @ApiPropertyOptional()
  cityName?: string | null;

  @ApiPropertyOptional()
  countryName?: string | null;
}

export class FavouriteItinerarySummaryDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ type: [String] })
  countries: string[];

  @ApiProperty()
  startDate: string;

  @ApiProperty()
  dayCount: number;

  @ApiPropertyOptional()
  authorName?: string | null;
}

export class FavouriteItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: FavouriteType })
  itemType: FavouriteType;

  @ApiProperty()
  itemId: string;

  @ApiProperty()
  createdAt: string;

  @ApiPropertyOptional({ type: FavouriteHotelSummaryDto })
  hotel?: FavouriteHotelSummaryDto | null;

  @ApiPropertyOptional({ type: FavouriteItinerarySummaryDto })
  itinerary?: FavouriteItinerarySummaryDto | null;
}

export class FavouritesPageDto {
  @ApiProperty({ type: [FavouriteItemDto] })
  items: FavouriteItemDto[];

  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;

  @ApiProperty()
  total: number;

  @ApiProperty()
  totalPages: number;
}

export class FavouriteStatusDto {
  @ApiProperty()
  isFavourite: boolean;
}

export class RemoveFavouriteResponseDto {
  @ApiProperty()
  removed: boolean;
}
