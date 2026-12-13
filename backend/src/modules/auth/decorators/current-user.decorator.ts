import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthClaims, AuthenticatedRequest } from '../auth.types';

/**
 * Extracts authenticated JWT claims attached by JwtAuthGuard.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthClaims | undefined => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.user;
  }
);
