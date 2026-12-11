import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateAirlineDto } from './create-airline.dto.js';

export class UpdateAirlineDto extends PartialType(
  OmitType(CreateAirlineDto, ['moderatorId'] as const), { skipNullProperties: false },
) {}
