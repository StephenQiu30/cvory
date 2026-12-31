import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  type ApiSchemas,
  parseContractInput,
  throwHttpError,
} from '../../../common';
import { PrismaService } from '../../../core';
import { Prisma, type BossConnection } from '../../../generated/prisma/client';
import { BossAdapter, digest, type Capability } from './adapter';
import { BossConnectionService, cancelPending } from './connection.service';
import { MATCH_VERSION, terms } from './matching';
import { assertActive, checkFilters, lockOwner, nextDaily } from './policy';

type Filters = ApiSchemas['BossFilters'];

@Injectable()
export class BossDiscovery {
  constructor(
    private readonly db: PrismaService,
    private readonly adapter: BossAdapter,
    private readonly access: BossConnectionService
  ) {}

  async schedule(
    user: string,
    input: ApiSchemas['BossSchedule']
  ): Promise<void> {
    checkFilters(input.filters);
    const end = new Date(input.until);
    const where = { user_id: user };
    const prior = await this.db.bossConnection.findUnique({ where });
    assertActive(prior, input, ['schedule', 'read']);
    await this.access.verifyAccess(prior, ['schedule', 'read']);
    await this.db.$transaction(async (tx) => {
      await lockOwner(tx, user);
      const row = await tx.bossConnection.findUnique({ where });
      assertActive(row, input, ['schedule', 'read']);
      // Compare with the preview after waiting for the grant and the owner lock.
      const next = nextDaily(new Date(), input.zone, input.daily_time, end);
      if (input.first_run && next?.getTime() !== Date.parse(input.first_run)) {
        throwHttpError(409, '下次筛选时刻已变化，请重新核对日程');
      }
      if (
        !next ||
        row.rule_version !== MATCH_VERSION ||
        row.last_error ||
        !!row.sync_token ||
        end > row.expires_at ||
        digest(input.filters) !== digest(row.filters)
      ) {
        throwHttpError(422, '请先同步相同的条件并核对下次时刻与授权期限');
      }
      await tx.bossConnection.update({
        where,
        data: {
          daily_time: input.daily_time,
          zone: input.zone,
          schedule_end: end,
          next_run: next,
          last_run: null,
          revision: { increment: 1 },
          sync_token: null,
          sync_until: null,
          cursor: null,
          pending_run: null,
          pending_result: Prisma.DbNull,
        },
      });
    });
  }

  // Atomically moving next_run before I/O claims exactly this scheduled occurrence.
  async due(row: BossConnection, now: Date): Promise<void> {
    if (
      !row.next_run ||
      row.next_run > now ||
      !row.schedule_end ||
      !row.zone ||
      !row.daily_time ||
      !row.filters
    ) {
      return;
    }
    const staleRules = row.rule_version !== MATCH_VERSION;
    const next = staleRules
      ? null
      : nextDaily(now, row.zone, row.daily_time, row.schedule_end);
    const claimed = await this.db.bossConnection.updateMany({
      where: {
        user_id: row.user_id,
        revision: row.revision,
        grant_id: row.grant_id,
        paused: false,
        revoked_at: null,
        next_run: row.next_run,
      },
      data: {
        last_run: row.next_run,
        next_run: next,
        ...(staleRules ? { last_error: true } : {}),
      },
    });
    if (
      !claimed.count ||
      staleRules ||
      row.schedule_end <= now ||
      row.expires_at <= now
    ) {
      return;
    }
    const filters = parseContractInput('BossFilters', row.filters);
    await this.sync(
      row.user_id,
      {
        filters,
        revision: row.revision,
        grant_id: row.grant_id,
        consent: true,
      },
      true
    );
  }

  async sync(
    user: string,
    input: ApiSchemas['BossSync'],
    scheduled = false
  ): Promise<void> {
    checkFilters(input.filters);
    const required: Capability[] = scheduled ? ['schedule', 'read'] : ['read'];
    const where = { user_id: user };
    const token = randomUUID();
    const initial = await this.db.$transaction(async (tx) => {
      await lockOwner(tx, user);
      const row = await tx.bossConnection.findUnique({ where });
      assertActive(row, input, required);
      if (row.sync_until && row.sync_until > new Date()) {
        throwHttpError(409, '上一次同步尚未结束');
      }
      if (
        (scheduled || row.daily_time) &&
        (row.rule_version !== MATCH_VERSION ||
          digest(row.filters) !== digest(input.filters))
      ) {
        throwHttpError(409, '请先停止旧日程再修改筛选条件');
      }
      if (scheduled && (!row.schedule_end || row.schedule_end <= new Date())) {
        throwHttpError(409, '日程已到期');
      }
      return tx.bossConnection.update({
        where,
        data: {
          sync_token: token,
          sync_until: new Date(Date.now() + 60000),
          ...(row.cursor &&
          row.pending_run &&
          row.rule_version === MATCH_VERSION &&
          digest(row.filters) === digest(input.filters)
            ? {}
            : {
                pending_run: randomUUID(),
                cursor: null,
                pending_result: Prisma.DbNull,
              }),
        },
      });
    });
    try {
      await this.access.verifyAccess(initial, required);
      const filters = input.filters;
      const query = {
        roles: terms(filters.roles),
        skills: terms(filters.skills),
        cities: terms(filters.cities),
      };
      let cursor =
        digest(initial.filters) === digest(filters)
          ? (initial.cursor ?? '')
          : '';
      const seen = new Set<string>();
      // Bound each call. The committed cursor survives a failed or interrupted page.
      for (let round = 0; round < 10; round++) {
        if (seen.has(cursor)) {
          throwHttpError(502, '渠道分页未推进');
        }
        seen.add(cursor);
        const live = await this.db.bossConnection.findUnique({ where });
        assertActive(live, input, required);
        if (
          live.sync_token !== token ||
          !live.sync_until ||
          live.sync_until <= new Date() ||
          (scheduled && (!live.schedule_end || live.schedule_end <= new Date()))
        ) {
          throwHttpError(409, '读取已停用');
        }
        const page = await this.adapter.call(
          'search',
          {
            subject: user,
            account_id: live.account_id,
            query,
            cursor,
            scheduled,
          },
          'BossPage',
          live.gateway_key
        );
        if (
          page.account_id !== live.account_id ||
          (page.cursor && seen.has(page.cursor))
        ) {
          throwHttpError(502, '渠道账户或分页异常');
        }
        await this.persistPage(live, filters, page, token, scheduled);
        if (!page.cursor) {
          return;
        }
        cursor = page.cursor;
      }
      throwHttpError(409, '已保存当前页，下次同步将继续读取');
    } catch (error) {
      await this.db.bossConnection.updateMany({
        where: { ...where, sync_token: token },
        data: { sync_token: null, sync_until: null, last_error: true },
      });
      throw error;
    }
  }

  private async persistPage(
    conn: BossConnection,
    filters: Filters,
    page: ApiSchemas['BossPage'],
    token: string,
    scheduled: boolean
  ): Promise<void> {
    const user = conn.user_id;
    const where = { user_id: user };
    const now = new Date();
    const unique = new Map<string, ApiSchemas['BossPosting']>();
    for (const item of page.items) {
      const last = unique.get(item.external_id);
      if (
        !item.external_id.trim() ||
        !item.recipient_id.trim() ||
        !item.source_version.trim() ||
        !item.role.trim() ||
        !item.company.trim() ||
        !item.recipient.trim() ||
        (last && digest(item) !== digest(last))
      ) {
        throwHttpError(502, '岗位身份或内容不一致，已停止同步');
      }
      unique.set(item.external_id, item);
    }
    await this.db.$transaction(
      async (tx) => {
        await lockOwner(tx, user);
        const current = await tx.bossConnection.findUnique({ where });
        assertActive(
          current,
          conn,
          scheduled ? ['read', 'schedule'] : ['read']
        );
        if (
          current.sync_token !== token ||
          !current.pending_run ||
          !current.sync_until ||
          current.sync_until <= now ||
          (scheduled && (!current.schedule_end || current.schedule_end <= now))
        ) {
          throwHttpError(409, '原同步已停止');
        }
        if (
          current.rule_version !== MATCH_VERSION ||
          digest(current.filters) !== digest(filters)
        ) {
          await cancelPending(tx, user, '筛选条件已变更，请重审');
        }
        const existing = await tx.bossPosting.findMany({
          where: { ...where, external_id: { in: [...unique.keys()] } },
        });
        const byId = new Map(existing.map((item) => [item.external_id, item]));
        const counts = current.pending_result
          ? parseContractInput('BossSyncCounts', current.pending_result)
          : { added: 0, updated: 0, unchanged: 0, removed: 0 };
        const run = current.pending_run;
        for (const item of unique.values()) {
          const old = byId.get(item.external_id);
          if (!old) {
            if (item.active) counts.added++;
            else counts.removed++;
            await tx.bossPosting.create({
              data: {
                ...where,
                external_id: item.external_id,
                details: item,
                observed_at: now,
                observed_run: run,
                changed_at: now,
              },
            });
          } else {
            const changed = digest(item) !== digest(old.details);
            if (old.observed_run === run && !changed) continue;
            if (!changed) counts.unchanged++;
            else if (!item.active) counts.removed++;
            else counts.updated++;
            await tx.bossPosting.update({
              where: { id: old.id },
              data: {
                observed_at: now,
                observed_run: run,
                ...(changed
                  ? {
                      details: item,
                      version: { increment: 1 },
                      changed_at: now,
                    }
                  : {}),
              },
            });
            if (changed) {
              await tx.bossAttempt.updateMany({
                where: {
                  posting_id: old.id,
                  state: { in: ['queued', 'checking'] },
                },
                data: {
                  state: 'skipped',
                  reason: item.active ? '岗位内容已变化' : '岗位已下架',
                  lease_end: null,
                  lease_id: null,
                  effect_key: null,
                  revision: { increment: 1 },
                },
              });
            }
          }
        }
        await tx.bossConnection.update({
          where,
          data: {
            filters,
            rule_version: MATCH_VERSION,
            cursor: page.cursor || null,
            last_error: !!page.cursor,
            ...(!page.cursor
              ? {
                  last_sync: now,
                  sync_token: null,
                  sync_until: null,
                  current_run: run,
                  last_result: counts,
                  pending_run: null,
                  pending_result: Prisma.DbNull,
                }
              : { pending_result: counts }),
          },
        });
      },
      { timeout: 15000 }
    );
  }
}
