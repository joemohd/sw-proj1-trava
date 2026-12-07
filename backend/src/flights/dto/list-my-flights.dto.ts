import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { CabinType, FlightStatus } from '../../database/schemas/flight.schema.js';
import { FlightStopResponseDto } from './flight-response.dto.js';

// FLT-03, FLT-30, GEN-05: query for GET /api/flights/mine
export class ListMyFlightsQueryDto {
  @ApiPropertyOptional({ description: 'Page number (10 items per page)', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ enum: FlightStatus, description: 'Filter by flight status' })
  @IsOptional()
  @IsEnum(FlightStatus)
  status?: FlightStatus;
}

export class ModeratorFlightStopDto extends FlightStopResponseDto {
  @ApiProperty({ example: 'CAI' })
  iataCode: string;

  @ApiProperty({ example: 'Cairo International Airport' })
  airportName: string;
}

export class ModeratorCabinSummaryDto {
  @ApiProperty({ enum: CabinType })
  name: CabinType;

  @ApiProperty({ description: 'Cents', example: 45000 })
  seatPrice: number;

  @ApiPropertyOptional({ example: 1 })
  freeBagCount?: number;

  @ApiProperty({ example: 23 })
  freeBagWeight: number;

  @ApiProperty({ example: 156 })
  seatCount: number;

  @ApiProperty({ example: 120 })
  availableSeats: number;

  @ApiProperty({ nullable: true, type: Number, example: 10 })
  firstRow: number | null;

  @ApiProperty({ nullable: true, type: Number, example: 35 })
  lastRow: number | null;

  @ApiProperty({ nullable: true, type: String, example: 'ABC-DEF' })
  layout: string | null;
}

export class ModeratorFlightItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  airlineId: string;

  @ApiProperty({ example: '123' })
  number: string;

  @ApiProperty({ enum: FlightStatus })
  status: FlightStatus;

  @ApiProperty({ type: ModeratorFlightStopDto })
  departure: ModeratorFlightStopDto;

  @ApiProperty({ type: ModeratorFlightStopDto })
  arrival: ModeratorFlightStopDto;

  @ApiProperty({ example: 32 })
  maxBagWeight: number;

  @ApiProperty({ type: [ModeratorCabinSummaryDto] })
  cabins: ModeratorCabinSummaryDto[];
}

export class ModeratorFlightsPageDto {
  @ApiProperty({ type: [ModeratorFlightItemDto] })
  items: ModeratorFlightItemDto[];

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  pageSize: number;

  @ApiProperty({ example: 1 })
  total: number;

  @ApiProperty({ example: 1 })
  totalPages: number;
}
