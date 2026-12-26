import { Controller, Post, HttpCode, UseGuards } from '@nestjs/common';
import { ContractBody, type ApiSchemas, throwHttpError } from '../../common';
import { PrismaService } from '../../core';
import type { Prisma, User } from '../../generated/prisma/client';
import { CurrentUser, JwtAuthGuard, type AuthClaims } from '../auth';
import { AdminGuard, lockAdmin, pageSize } from './access';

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
export class UsersController {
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
        take: pageSize,
        skip: (body.page - 1) * pageSize,
        orderBy: [{ created_at: 'desc' }, { id: 'asc' }],
      }),
      this.prisma.user.count({ where }),
      this.prisma.adminEvent.findMany({
        where: {
          category: 'management',
          action: {
            in: ['promote', 'demote', 'disable', 'enable', 'revoke', 'link'],
          },
        },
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
      const actor = await lockAdmin(tx, claims, id);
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
        data: {
          actor,
          target: user.email,
          action,
          endpoint: 'POST /api/admin/users/action',
        },
      });
      return present(user);
    });
  }
}
