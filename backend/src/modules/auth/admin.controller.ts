import {
  Controller,
  Post,
  HttpCode,
  UseGuards,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ContractBody, type ApiSchemas, throwHttpError } from '../../common';
import { PrismaService } from '../../core';
import type { Prisma, User } from '../../generated/prisma/client';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import type { AuthenticatedRequest, AuthClaims } from './auth.types';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    return (
      context.switchToHttp().getRequest<AuthenticatedRequest>().user?.role ===
      'admin'
    );
  }
}

function present(user: User): ApiSchemas['ManagedUser'] {
  const { id, email, role, disabled, identity } = user;
  return {
    id,
    email,
    role,
    disabled,
    created_at: user.created_at.toISOString(),
    last_login_at: user.last_login_at?.toISOString() ?? null,
    provider: identity?.split(':')[0] ?? 'legacy',
  };
}

@Controller('admin/users')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('query')
  @HttpCode(200)
  async query(
    @ContractBody('UserQuery') body: ApiSchemas['UserQuery']
  ): Promise<ApiSchemas['UserPage']> {
    const search = body.search.trim();
    const filter = body.filter;
    const where: Prisma.UserWhereInput = {
      role: filter === 'admin' || filter === 'user' ? filter : undefined,
      disabled:
        filter === 'active' || filter === 'disabled'
          ? filter === 'disabled'
          : undefined,
      OR: [
        { email: { contains: search, mode: 'insensitive' as const } },
        { id: search },
      ],
    };
    const [rows, total, events] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        take: 20,
        skip: (body.page - 1) * 20,
        orderBy: [{ created_at: 'desc' }, { id: 'asc' }],
      }),
      this.prisma.user.count({ where }),
      this.prisma.adminEvent.findMany({
        take: 10,
        orderBy: { created_at: 'desc' },
      }),
    ]);
    return {
      users: rows.map(present),
      total,
      events: events.map((e) => ({
        actor: e.actor,
        target: e.target,
        action: e.action as ApiSchemas['AdminEvent']['action'],
        created_at: e.created_at.toISOString(),
      })),
    };
  }

  @Post('action')
  @HttpCode(200)
  async manage(
    @CurrentUser() claims: AuthClaims,
    @ContractBody('UserAction') { id, action }: ApiSchemas['UserAction']
  ): Promise<ApiSchemas['ManagedUser']> {
    if (id === claims.sub) throwHttpError(403, '不能修改自己的账号');
    return this.prisma.$transaction(async (tx) => {
      // Lock actor and target in a stable order so concurrent admins cannot remove each other.
      for (const userId of [claims.sub, id].sort()) {
        await tx.user.updateMany({
          where: { id: userId },
          data: { session_version: { increment: 0 } },
        });
      }
      const actor = await tx.user.findUnique({ where: { id: claims.sub } });
      if (
        !actor ||
        actor.disabled ||
        actor.role !== 'admin' ||
        actor.session_version !== claims.version
      )
        throwHttpError(403, '权限已变更');
      const before = await tx.user.findUnique({ where: { id } });
      if (!before) throwHttpError(404, '用户不存在');
      if (action === 'promote' && (!before.identity || before.disabled))
        throwHttpError(400, '请先启用并关联账号');
      const changes = {
        promote: { role: 'admin' },
        demote: { role: 'user' },
        disable: { disabled: true },
        enable: { disabled: false },
        revoke: {},
      } as const;
      const user = await tx.user.update({
        where: { id },
        data: { ...changes[action], session_version: { increment: 1 } },
      });
      await tx.adminEvent.create({
        data: { actor: actor.email, target: user.email, action },
      });
      return present(user);
    });
  }
}
