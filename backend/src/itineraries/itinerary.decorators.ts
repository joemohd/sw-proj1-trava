import { applyDecorators } from '@nestjs/common';
import { ApiCookieAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { UserRole } from '../database/schemas/user.schema.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

export const TravelerOnly = () =>
  applyDecorators(
    Roles(UserRole.USER),
    ApiCookieAuth(),
    ApiUnauthorizedResponse({ description: 'Not logged in.' }),
    ApiForbiddenResponse({ description: 'Only registered users (travelers) manage itineraries.' }),
  );
