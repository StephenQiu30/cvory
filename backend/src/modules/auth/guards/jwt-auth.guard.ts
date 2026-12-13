import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { throwHttpError } from '../../../common';
import { AuthService } from '../auth.service';
import type { AuthenticatedRequest } from '../auth.types';

const BEARER_TOKEN_PATTERN = /^Bearer (\S+)$/i;

/**
 * Verifies Bearer access tokens and attaches decoded user claims to the request.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.headers.authorization ?? '';
    const token = BEARER_TOKEN_PATTERN.exec(authHeader)?.[1];
    if (!token) {
      throwHttpError(401, '缺少访问令牌');
    }
    request.user = await this.authService.verifyAccessToken(token);
    return true;
  }
}
