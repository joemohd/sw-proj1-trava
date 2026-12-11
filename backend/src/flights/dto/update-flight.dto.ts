import { PartialType, PickType } from '@nestjs/swagger';
import { CreateFlightDto } from './create-flight.dto.js';

export class UpdateFlightDto extends PartialType(
  PickType(CreateFlightDto, ['departureAirportId', 'departureLocalTime', 'arrivalAirportId', 'arrivalLocalTime'] as const),
) {}
