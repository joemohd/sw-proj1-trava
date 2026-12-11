import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export const Cookie = createParamDecorator((name: string, context: ExecutionContext): string | undefined => {
  const cookies = context.switchToHttp().getRequest<Request>().cookies as Record<string, unknown> | undefined;
  const value = cookies?.[name];
  if (typeof value === 'string') {
    return value;
  }
  return undefined;
});
