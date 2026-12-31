import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  type ApiSchemas,
  parseContractInput,
  throwHttpError,
} from '../../../common';
import { PrismaService } from '../../../core';
import { Prisma, type BossConnection } from '../../../generated/prisma/client';
import { retentionDays } from '../records.service';
import { BossAdapter, type Capability } from './adapter';
import { MATCH_VERSION } from './matching';
import {
  assertActive,
  candidate,
  DAY,
  lockOwner,
  nextDaily,
  type Tx,
} from './policy';

export async function cancelPending(
  tx: Tx,
  user: string,
  reason: string
): Promise<void> {
  await tx.bossAttempt.updateMany({
    where: { batch: { user_id: user }, state: { in: ['queued', 'checking'] } },
    data: {
      state: 'skipped',
      reason,
      effect_key: null,
      lease_id: null,
      lease_end: null,
      revision: { increment: 1 },
    },
  });
}
@Injectable()
export class BossConnectionService {
  constructor(
    private readonly db: PrismaService,
    private readonly adapter: BossAdapter
  ) {}

  async status(user: string): Promise<ApiSchemas['BossStatus']> {
    const status: ApiSchemas['BossStatus'] = {
      mode: this.adapter.mode,
      reason: this.adapter.reason,
      background_available: this.adapter.background,
      retention_days: retentionDays(),
      candidates: [],
      attempts: [],
    };
    const row = await this.db.bossConnection.findFirst({
      where: { user_id: user, purge_at: { gt: new Date() } },
      include: {
        postings: { orderBy: [{ changed_at: 'desc' }, { id: 'asc' }] },
        batches: {
          orderBy: { created_at: 'desc' },
          include: {
            attempts: {
              orderBy: { created_at: 'asc' },
              include: { events: { orderBy: { occurred_at: 'asc' } } },
            },
          },
        },
      },
    });
    if (!row) {
      return status;
    }
    if (
      row.gateway_key !== this.adapter.gatewayKey ||
      row.granted_at.getTime() + retentionDays() * DAY < row.purge_at.getTime()
    ) {
      status.mode = 'off';
      status.background_available = false;
      status.reason ||= '渠道环境或留存设置已变化，原授权仅供查看和清理。';
    }
    status.session = {
      simulated: row.simulated,
      expired: row.expires_at <= new Date(),
      grant_id: row.grant_id,
      revision: row.revision,
      policy: row.policy,
      label: row.label,
      capabilities: (row.capabilities as Capability[]).filter(
        (cap) => cap === 'read' || this.adapter.enabled(cap)
      ),
      expires_at: row.expires_at.toISOString(),
      paused: row.paused,
      revoked: !!row.revoked_at,
      retention_end: row.purge_at.toISOString(),
      last_sync: row.last_sync?.toISOString(),
      last_error:
        row.last_error || (!!row.filters && row.rule_version !== MATCH_VERSION),
      last_result: row.last_result
        ? parseContractInput('BossSyncCounts', row.last_result)
        : undefined,
      filters: row.filters
        ? parseContractInput('BossFilters', row.filters)
        : undefined,
      daily_time: row.daily_time ?? undefined,
      zone: row.zone ?? undefined,
      schedule_end: row.schedule_end?.toISOString(),
      next_run: row.next_run?.toISOString(),
      last_run: row.last_run?.toISOString(),
    };
    status.candidates = row.postings.map((p) => candidate(p, row));
    status.attempts = row.batches.flatMap((b) =>
      b.attempts.map((a) => ({
        id: a.id,
        batch_id: b.id,
        request_id: b.request_id,
        background: b.background,
        max_count: b.max_count,
        max_fen: b.max_fen,
        used_count: b.used_count,
        reserved_fen: b.reserved_fen,
        starts_at: b.starts_at.toISOString(),
        ends_at: b.ends_at.toISOString(),
        started_at: a.started_at?.toISOString(),
        state: a.state as ApiSchemas['BossAttempt']['state'],
        reason: a.reason,
        review: parseContractInput('BossReview', a.command),
        events: a.events.map((e) => ({
          kind: e.kind as ApiSchemas['BossReceipt']['kind'],
          occurred_at: e.occurred_at.toISOString(),
        })),
      }))
    );
    return status;
  }

  async grant(user: string, input: ApiSchemas['BossGrant']): Promise<void> {
    const { offer, account, gateway, simulated } =
      await this.adapter.binding(user);
    const now = new Date();
    const days = retentionDays();
    const expires = new Date(input.expires_at);
    const purge = new Date(now.getTime() + days * DAY);
    if (
      input.policy !== offer.policy ||
      days !== input.retention_days ||
      !input.capabilities.includes('read') ||
      !input.capabilities.every((c) => offer.capabilities.includes(c)) ||
      expires <= now ||
      expires > purge ||
      expires > new Date(offer.expires_at)
    ) {
      throwHttpError(409, '账号、许可、留存或有效期已变化，请重新授权');
    }
    try {
      await this.db.$transaction(async (tx) => {
        await lockOwner(tx, user);
        await tx.bossConnection.deleteMany({
          where: { user_id: user, purge_at: { lte: now } },
        });
        await tx.bossConnection.create({
          data: {
            user_id: user,
            account_id: account,
            gateway_key: gateway,
            simulated,
            label: offer.label,
            grant_id: randomUUID(),
            capabilities: input.capabilities,
            policy: input.policy,
            granted_at: now,
            expires_at: expires,
            purge_at: purge,
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throwHttpError(409, '该账号已有关联，请先检查已有授权和操作结果');
      }
      throw error;
    }
  }

  async verifyAccess(
    row: BossConnection,
    required: Capability[],
    allowPaused = false
  ): Promise<void> {
    assertActive(row, row, required, new Date(), allowPaused);
    if (
      row.gateway_key !== this.adapter.gatewayKey ||
      !required.every((cap) => this.adapter.enabled(cap))
    ) {
      throwHttpError(403, '原渠道已关闭或对应能力已停用');
    }
    const { offer, account } = await this.adapter.binding(row.user_id);
    if (
      account !== row.account_id ||
      offer.policy !== row.policy ||
      new Date(offer.expires_at) < row.expires_at ||
      !required.every((c) => offer.capabilities.includes(c))
    ) {
      throwHttpError(403, '渠道权限或绑定账号已变化，请重新核实');
    }
  }

  async control(user: string, input: ApiSchemas['BossControl']): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await lockOwner(tx, user);
      const where = { user_id: user };
      const row = await tx.bossConnection.findUnique({ where });
      if (row?.grant_id !== input.grant_id || row.revision !== input.revision) {
        throwHttpError(409, '控制状态已变化，请刷新后重试');
      }
      if (input.operation === 'erase') {
        if (!row.revoked_at) {
          throwHttpError(409, '请先撤销授权并核查在途动作');
        }
        await tx.bossConnection.delete({ where });
        return;
      }
      if (row.revoked_at) {
        throwHttpError(409, '该授权已撤销');
      }
      if (input.operation === 'cancel') {
        if (!input.attempt_id) throwHttpError(422, '请指定要取消的批次项');
        const canceled = await tx.bossAttempt.updateMany({
          where: {
            id: input.attempt_id,
            batch: { user_id: user, grant_id: row.grant_id, background: true },
            state: { in: ['queued', 'checking'] },
            started_at: null,
          },
          data: {
            state: 'skipped',
            reason: '本人已取消',
            effect_key: null,
            lease_id: null,
            lease_end: null,
            revision: { increment: 1 },
          },
        });
        if (!canceled.count)
          throwHttpError(409, '此项已开始、已结束或不可用，请刷新记录');
        return;
      }
      const data: Prisma.BossConnectionUpdateInput = {
        revision: { increment: 1 },
        sync_token: null,
        sync_until: null,
        cursor: null,
        pending_run: null,
        pending_result: Prisma.DbNull,
      };
      const stopSchedule = {
        daily_time: null,
        zone: null,
        schedule_end: null,
        next_run: null,
      };
      switch (input.operation) {
        case 'revoke':
          Object.assign(data, stopSchedule, {
            revoked_at: new Date(),
            paused: true,
          });
          await cancelPending(tx, user, '已撤销授权');
          break;
        case 'stop_schedule':
          Object.assign(data, stopSchedule);
          break;
        case 'pause':
          data.paused = true;
          data.next_run = null;
          // Pause wins before the durable start boundary. A foreground action is never replayed.
          await tx.bossAttempt.updateMany({
            where: {
              batch: { user_id: user, background: false },
              state: { in: ['queued', 'checking'] },
            },
            data: {
              state: 'skipped',
              reason: '本次操作已暂停，需重新确认',
              effect_key: null,
              revision: { increment: 1 },
              lease_id: null,
              lease_end: null,
            },
          });
          await tx.bossAttempt.updateMany({
            where: {
              batch: { user_id: user, background: true },
              state: { in: ['queued', 'checking'] },
            },
            data: {
              state: 'queued',
              reason: '已暂停',
              revision: { increment: 1 },
              lease_id: null,
              lease_end: null,
            },
          });
          break;
        case 'resume': {
          assertActive(row, input, ['read'], new Date(), true);
          if (!row.paused || row.gateway_key !== this.adapter.gatewayKey) {
            throwHttpError(409, '当前状态不允许恢复执行');
          }
          data.paused = false;
          if (row.zone && row.daily_time && row.schedule_end) {
            data.next_run = nextDaily(
              new Date(),
              row.zone,
              row.daily_time,
              row.schedule_end
            );
          }
          const waiting = await tx.bossAttempt.findMany({
            where: {
              batch: {
                user_id: user,
                background: true,
                grant_id: row.grant_id,
              },
              state: 'queued',
            },
            include: { batch: true },
          });
          if (waiting.length) {
            await tx.bossNotice.createMany({
              data: waiting.map((a) => ({
                attempt_id: a.id,
                revision: a.revision,
                available_at: a.batch.starts_at,
              })),
              skipDuplicates: true,
            });
            await tx.bossAttempt.updateMany({
              where: { id: { in: waiting.map((a) => a.id) } },
              data: { reason: '等待重新核对' },
            });
          }
          break;
        }
      }
      await tx.bossConnection.update({ where, data });
    });
  }
}
