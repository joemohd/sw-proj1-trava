import { ApiProperty } from '@nestjs/swagger';
import { ProviderStatus } from '../../database/schemas/provider.schema.js';

// FLT-01: public profile; no moderator account or private configuration.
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

// FLT-01: assigned airline profile for the authenticated airline moderator (includes status).
export class MyAirlineProfileDto extends AirlineProfileDto {
  @ApiProperty({ enum: ProviderStatus, example: ProviderStatus.ACTIVE })
  status: ProviderStatus;
}
