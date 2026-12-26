import { Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { type ApiSchemas, ContractBody, throwHttpError } from '../../common';
import { PrismaService } from '../../core';
import type { AdminEvent, Prisma } from '../../generated/prisma/client';
import { CurrentUser, JwtAuthGuard, type AuthClaims } from '../auth';
import { AdminGuard, lockAdmin, pageSize } from './access';

const day = 86_400_000;
const orderBy = [
  { created_at: 'desc' },
  { id: 'desc' },
] satisfies Prisma.AdminEventOrderByWithRelationInput[];
function presentLog(row: AdminEvent): ApiSchemas['PlatformLog'] {
  return {
    id: row.id,
    category: row.category as ApiSchemas['PlatformLog']['category'],
    action: row.action,
    actor: row.actor,
    target: row.target,
    status: row.status,
    endpoint: row.endpoint,
    duration_ms: row.duration_ms,
    created_at: row.created_at.toISOString(),
  };
}

@Controller('admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class PlatformController {
  constructor(private readonly db: PrismaService) {}

  @Get('overview')
  async overview(): Promise<ApiSchemas['AdminOverview']> {
    const since = new Date(Date.now() - day);
    const templateCounts = this.db.resume.groupBy({
      by: ['template_id'],
      where: { deleted_at: null },
      _count: { _all: true },
      orderBy: [{ _count: { id: 'desc' } }, { template_id: 'asc' }],
    });
    const [
      users,
      admins,
      disabled,
      templates,
      shared,
      exports,
      failures,
      recent,
    ] = await this.db.$transaction([
      this.db.user.count(),
      this.db.user.count({ where: { role: 'admin', disabled: false } }),
      this.db.user.count({ where: { disabled: true } }),
      templateCounts,
      this.db.resume.count({
        where: { deleted_at: null, share_enabled: true },
      }),
      this.db.adminEvent.count({
        where: {
          action: 'export',
          status: { lt: 400 },
          created_at: { gte: since },
        },
      }),
      this.db.adminEvent.count({
        where: { status: { gte: 400 }, created_at: { gte: since } },
      }),
      this.db.adminEvent.findMany({ take: 6, orderBy }),
    ]);
    return {
      users,
      admins,
      disabled,
      resumes: templates.reduce((total, r) => total + r._count._all, 0),
      shared,
      exports,
      failures,
      templates: templates.map((r) => ({
        template_id:
          r.template_id as ApiSchemas['TemplateCount']['template_id'],
        total: r._count._all,
      })),
      recent: recent.map(presentLog),
    };
  }

  @Post('logs/query')
  @HttpCode(200)
  async logs(
    @ContractBody('LogQuery') query: ApiSchemas['LogQuery']
  ): Promise<ApiSchemas['LogPage']> {
    const { category, result, period, page } = query;
    const days = { day: 1, week: 7, month: 30, all: 0 }[period];
    const contains = {
      contains: query.search.trim(),
      mode: 'insensitive' as const,
    };
    const where: Prisma.AdminEventWhereInput = {
      category:
        category === 'all'
          ? undefined
          : category === 'export'
            ? 'business'
            : category,
      action: category === 'export' ? 'export' : undefined,
      status:
        result === 'all'
          ? undefined
          : result === 'failed'
            ? { gte: 400 }
            : { lt: 400 },
      created_at: days ? { gte: new Date(Date.now() - days * day) } : undefined,
      OR: contains.contains
        ? [
            { id: query.search.trim() },
            { actor: contains },
            { target: contains },
            { endpoint: contains },
            { action: contains },
          ]
        : undefined,
    };
    const [logs, total] = await this.db.$transaction([
      this.db.adminEvent.findMany({
        where,
        orderBy,
        take: pageSize,
        skip: (page - 1) * pageSize,
      }),
      this.db.adminEvent.count({ where }),
    ]);
    return { logs: logs.map(presentLog), total };
  }

  @Post('resumes/query')
  @HttpCode(200)
  async resumes(
    @ContractBody('AdminResumeQuery') query: ApiSchemas['AdminResumeQuery']
  ): Promise<ApiSchemas['AdminResumePage']> {
    const { filter, page, template_id: templateId } = query;
    const search = query.search.trim();
    const where: Prisma.ResumeWhereInput = {
      deleted_at:
        filter === 'deleted'
          ? { not: null }
          : filter === 'all'
            ? undefined
            : null,
      share_enabled:
        filter === 'shared' ? true : filter === 'private' ? false : undefined,
      template_id: templateId,
      OR: search
        ? [
            { id: { startsWith: search } },
            { user_id: search },
            { users: { email: { contains: search, mode: 'insensitive' } } },
          ]
        : undefined,
    };
    const [rows, total] = await this.db.$transaction([
      this.db.resume.findMany({
        where,
        orderBy: [{ updated_at: 'desc' }, { id: 'asc' }],
        take: pageSize,
        skip: (page - 1) * pageSize,
        // Do not load private titles, resume bodies or share credentials.
        select: {
          id: true,
          users: { select: { email: true } },
          template_id: true,
          version: true,
          share_enabled: true,
          created_at: true,
          updated_at: true,
          deleted_at: true,
        },
      }),
      this.db.resume.count({ where }),
    ]);
    return {
      total,
      resumes: rows.map((row) => ({
        id: row.id,
        owner: row.users.email,
        template_id:
          row.template_id as ApiSchemas['AdminResume']['template_id'],
        version: row.version,
        state: row.deleted_at
          ? 'deleted'
          : row.share_enabled
            ? 'shared'
            : 'private',
        created_at: row.created_at.toISOString(),
        updated_at: row.updated_at.toISOString(),
      })),
    };
  }

  @Post('resumes/revoke')
  @HttpCode(200)
  async revoke(
    @CurrentUser() claims: AuthClaims,
    @ContractBody('RevokeShare') body: ApiSchemas['RevokeShare']
  ): Promise<ApiSchemas['RevokeResult']> {
    return this.db.$transaction(async (tx) => {
      const actor = await lockAdmin(tx, claims);
      const { count } = await tx.resume.updateMany({
        where: {
          id: body.id,
          share_enabled: true,
          deleted_at: null,
          updated_at: new Date(body.updated_at),
        },
        data: {
          share_enabled: false,
          share_token: null,
          updated_at: new Date(),
        },
      });
      if (!count) {
        throwHttpError(409, '分享状态已变化，请刷新重试');
      }
      await tx.adminEvent.create({
        data: {
          actor,
          target: body.id,
          action: 'revoke_share',
          endpoint: 'POST /api/admin/resumes/revoke',
        },
      });
      return { revoked: true };
    });
  }
}
