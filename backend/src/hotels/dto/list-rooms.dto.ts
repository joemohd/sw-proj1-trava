import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsMongoId, IsOptional, Min } from 'class-validator';

// HTL-03, GEN-05: query for GET /api/hotels/:id/rooms
export class ListRoomsQueryDto {
  @ApiPropertyOptional({ description: 'Page number (10 rooms per page)', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;
}

// HTL-01: optional countryId filter for GET /api/hotels/cities
export class ListCitiesQueryDto {
  @ApiPropertyOptional({ description: 'Filter cities by country ObjectId' })
  @IsOptional()
  @IsMongoId()
  countryId?: string;
}
