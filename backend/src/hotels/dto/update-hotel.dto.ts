import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateHotelDto } from './create-hotel.dto.js';

export class UpdateHotelDto extends PartialType(
  OmitType(CreateHotelDto, ['moderatorId'] as const), { skipNullProperties: false },
) {}
