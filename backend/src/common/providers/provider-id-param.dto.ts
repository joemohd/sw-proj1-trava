import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

export class ProviderIdParamDto {
  @ApiProperty({ description: 'Hotel or airline ObjectId' })
  @IsMongoId()
  id: string;
}
