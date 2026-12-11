import { ApiProperty } from '@nestjs/swagger';
import { ProviderStatus } from '../../database/schemas/provider.schema.js';

export class AirlineProfileDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  iataCode: string;

  @ApiProperty()
  logoUrl: string;
}

export class MyAirlineProfileDto extends AirlineProfileDto {
  @ApiProperty({ enum: ProviderStatus, example: ProviderStatus.ACTIVE })
  status: ProviderStatus;
}
