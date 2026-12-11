import { applyDecorators } from '@nestjs/common';
import { ApiCookieAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../database/schemas/user.schema.js';

export const LoginRequired = () =>
  applyDecorators(
    Roles(UserRole.USER),
    ApiCookieAuth(),
    ApiUnauthorizedResponse({ description: 'Not logged in.' }),
    ApiForbiddenResponse({ description: 'Only registered users can perform this action.' }),
  );
