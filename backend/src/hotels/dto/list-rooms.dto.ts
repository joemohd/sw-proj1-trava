import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsMongoId, IsOptional, Min } from 'class-validator';

export class ListRoomsQueryDto {
  @ApiPropertyOptional({ description: 'Page number (10 rooms per page)', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;
}

export class ListCitiesQueryDto {
  @ApiPropertyOptional({ description: 'Filter cities by country ObjectId' })
  @IsOptional()
  @IsMongoId()
  countryId?: string;
}
