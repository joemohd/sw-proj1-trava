import { IsStrongPassword } from '../../auth/dto/password.rules.js';

export class ResetUserPasswordDto {
  @IsStrongPassword()
  temporaryPassword: string;
}
