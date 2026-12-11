import { ApiProperty } from '@nestjs/swagger';
import { Equals, IsBoolean } from 'class-validator';

export class DeactivateAccountDto {
  @ApiProperty({ description: 'Explicit confirmation of account deactivation; must be true', example: true })
  @IsBoolean()
  @Equals(true)
  confirm: boolean;
}
