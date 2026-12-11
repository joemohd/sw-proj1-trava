import { PartialType, PickType } from '@nestjs/swagger';
import { CreateCabinDto } from './create-flight.dto.js';

export class UpdateCabinDto extends PartialType(PickType(CreateCabinDto, ['seatPrice', 'firstRow', 'lastRow'] as const)) {}
