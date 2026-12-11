import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../../database/schemas/user.schema.js';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: [UserRole, ...UserRole[]]) => SetMetadata(ROLES_KEY, roles);
