import { Injectable } from '@nestjs/common';
import {
  parseContractInput,
  throwHttpError,
  type ApiSchemas,
} from '../../../common';
import { PrismaService } from '../../../core';
import { BossAdapter, digest } from './adapter';
import { BossConnectionService } from './connection.service';
import { assertActive, lockOwner } from './policy';
import type { Review } from './review.service';

type Event = ApiSchemas['BossEvent'];
type Result = ApiSchemas['BossResult'];
function relevant(
  event: Event,
  id: string,
  account: string,
  review: Review,
  start: Date
): boolean {
  const { posting, selection } = review;
  if (
    event.attempt_id !== id ||
    event.account_id !== account ||
    event.external_id !== posting.external_id ||
    event.source_version !== posting.source_version ||
    event.recipient_id !== posting.recipient_id ||
    !event.event_id.trim() ||
    event.action !== selection.action ||
    event.attachment_id !== review.attachment_id ||
    event.attachment_version !== review.attachment_version ||
    Date.parse(event.occurred_at) < start.getTime() - 60000 ||
    Date.parse(event.occurred_at) > Date.now() + 60000
  ) {
    return false;
  }
  switch (event.kind) {
    case 'opened':
      return event.action === 'open';
    case 'requested':
    case 'accepted':
    case 'declined':
      return event.action === 'request';
    case 'sent':
      return event.action === 'send' || review.automatic_delivery;
    case 'failed':
    case 'read':
    case 'replied':
      return true;
  }
}

@Injectable()
export class BossReceipts {
  constructor(
    private readonly db: PrismaService,
    private readonly adapter: BossAdapter,
    private readonly access: BossConnectionService
  ) {}

  async verify(user: string, id: string): Promise<void> {
    const row = await this.db.bossAttempt.findFirst({
      where: { id, batch: { user_id: user }, started_at: { not: null } },
      include: { batch: { include: { connection: true } } },
    });
    if (!row) {
      throwHttpError(404, '未找到本人已开始的动作');
    }
    const conn = row.batch.connection;
    await this.access.verifyAccess(conn, ['verify'], true);
    const live = await this.db.bossConnection.findUnique({
      where: { user_id: user },
    });
    assertActive(live, conn, ['verify'], new Date(), true);
    const result = await this.adapter.call(
      'verify',
      { subject: user, account_id: conn.account_id, attempt_id: id },
      'BossResult',
      conn.gateway_key
    );
    await this.accept(user, id, result);
  }

  // Only authenticated adapter results reach this method. Never manufacture receipt data from a status code.
  async accept(user: string, id: string, result: Result): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await lockOwner(tx, user);
      const row = await tx.bossAttempt.findFirst({
        where: { id, batch: { user_id: user } },
        include: { batch: { include: { connection: true } }, events: true },
      });
      if (!row?.started_at) {
        return;
      }
      const conn = row.batch.connection;
      if (
        conn.revoked_at ||
        conn.purge_at <= new Date() ||
        row.batch.grant_id !== conn.grant_id
      ) {
        return;
      }
      const review = parseContractInput('BossReview', row.command);
      let conflict = row.state === 'conflict';
      const kinds = new Set(row.events.map((e) => e.kind));
      const matching =
        result.account_id === conn.account_id && result.attempt_id === id;
      for (const item of matching ? result.events : []) {
        if (!relevant(item, id, conn.account_id, review, row.started_at)) {
          continue;
        }
        const key = digest([conn.account_id, item.event_id]);
        const prior = await tx.bossEvent.findUnique({
          where: { event_key: key },
        });
        if (prior) {
          if (
            prior.attempt_id !== id ||
            prior.kind !== item.kind ||
            prior.occurred_at.getTime() !== Date.parse(item.occurred_at)
          ) {
            conflict = true;
          }
          continue;
        }
        await tx.bossEvent.create({
          data: {
            attempt_id: id,
            event_key: key,
            kind: item.kind,
            occurred_at: new Date(item.occurred_at),
          },
        });
        kinds.add(item.kind);
      }
      const positive =
        kinds.has('opened') ||
        kinds.has('sent') ||
        kinds.has('accepted') ||
        kinds.has('requested');
      const negative = kinds.has('declined') || kinds.has('failed');
      if (
        (positive && kinds.has('failed')) ||
        (kinds.has('declined') && (kinds.has('accepted') || kinds.has('sent')))
      ) {
        conflict = true;
      }
      const state = conflict
        ? 'conflict'
        : positive || negative
          ? 'confirmed'
          : 'unknown';
      await tx.bossAttempt.update({
        where: { id },
        data: {
          state,
          reason: conflict
            ? '渠道证据冲突，请人工核实'
            : state === 'unknown'
              ? '未取得对应动作的回执，仅可核查'
              : '',
        },
      });
    });
  }
}
