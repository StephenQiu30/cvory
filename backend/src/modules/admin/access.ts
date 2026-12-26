import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthClaims, AuthenticatedRequest } from '../auth';
import { throwHttpError } from '../../common';
import type { Prisma } from '../../generated/prisma/client';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    return (
      context.switchToHttp().getRequest<AuthenticatedRequest>().user?.role ===
      'admin'
    );
  }
}

export const pageSize = 20;

// Use the same lock order for every mutation, including two admins editing each other.
export async function lockAdmin(
  tx: Prisma.TransactionClient,
  claims: AuthClaims,
  targetId?: string
): Promise<string> {
  const ids = targetId ? [claims.sub, targetId].sort() : [claims.sub];
  for (const id of ids) {
    await tx.user.updateMany({
      where: { id },
      data: { session_version: { increment: 0 } },
    });
  }
  const actor = await tx.user.findUnique({ where: { id: claims.sub } });
  if (
    !actor ||
    actor.disabled ||
    actor.role !== 'admin' ||
    actor.session_version !== claims.version
  ) {
    throwHttpError(403, '权限已变更');
  }
  return actor.email;
}
