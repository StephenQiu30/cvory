import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  type ApiSchemas,
  parseContractInput,
  throwHttpError,
} from '../../../common';
import { PrismaService } from '../../../core';
import { Prisma } from '../../../generated/prisma/client';
import { BossAdapter, digest } from './adapter';
import { assertActive, lockOwner, type Tx } from './policy';
import {
  BossReviewService,
  effect,
  requirements,
  type Review,
} from './review.service';
import { BossReceipts } from './receipt.service';

type Submit = ApiSchemas['BossSubmit'];
interface Claim {
  id: string;
  user: string;
  lease: string;
  revision: number;
  review: Review;
  control: number;
  background: boolean;
}
const LEASE_MS = 30000;

function sameRequest(stored: string, request: string): void {
  if (stored !== request) {
    throwHttpError(409, '该请求编号已用于其他内容，请核对原操作');
  }
}

function jobScope(review: Review): string {
  return digest([review.posting.external_id, review.posting.recipient_id]);
}

@Injectable()
export class BossDispatch {
  constructor(
    private readonly db: PrismaService,
    private readonly adapter: BossAdapter,
    private readonly reviews: BossReviewService,
    private readonly receipts: BossReceipts
  ) {}

  async submit(user: string, body: Submit): Promise<void> {
    const key = {
      user_id_request_id: { user_id: user, request_id: body.request_id },
    };
    const fingerprint = digest(body);
    const prior = await this.db.bossBatch.findUnique({ where: key });
    if (prior) {
      sameRequest(prior.fingerprint, fingerprint);
      return;
    }
    if (
      !body.background &&
      (body.items.length !== 1 || body.starts_at || body.max_count !== 1)
    ) {
      throwHttpError(422, '单岗操作只允许立即执行一项');
    }
    if (body.background && (!this.adapter.background || !body.starts_at)) {
      throwHttpError(403, '后台执行未开通或未指定开始时间');
    }
    const start = body.starts_at ? new Date(body.starts_at) : new Date();
    const end = new Date(body.ends_at);
    if (
      end <= start ||
      end <= new Date() ||
      body.items.length > body.max_count
    ) {
      throwHttpError(422, '请核对执行时段与数量上限');
    }
    const reviews: Review[] = [];
    const targets = new Set<string>();
    // Preflight is read-only. Admission is atomic, even if an item changes during the review.
    for (const item of body.items) {
      const review = await this.reviews.preview(
        user,
        item.selection,
        body.background
      );
      if (
        review.digest !== item.digest ||
        new Date(review.expires_at) < end ||
        targets.has(jobScope(review))
      ) {
        throwHttpError(409, '预览已变化、重复或超过有效期，请重新核对');
      }
      targets.add(jobScope(review));
      reviews.push(review);
    }
    if (reviews.reduce((sum, r) => sum + r.fee_fen, 0) > body.max_fen) {
      throwHttpError(422, '费用超过本次上限');
    }
    let single: string | undefined;
    try {
      single = await this.db.$transaction(
        async (tx) => {
          await lockOwner(tx, user);
          const existing = await tx.bossBatch.findUnique({ where: key });
          if (existing) {
            sameRequest(existing.fingerprint, fingerprint);
            return;
          }
          const conn = await tx.bossConnection.findUnique({
            where: { user_id: user },
          });
          assertActive(conn, reviews[0].selection, ['read', 'verify']);
          const batch = await tx.bossBatch.create({
            data: {
              ...key.user_id_request_id,
              fingerprint,
              grant_id: conn.grant_id,
              background: body.background,
              starts_at: start,
              ends_at: end,
              max_count: body.max_count,
              max_fen: body.max_fen,
            },
          });
          let id: string | undefined;
          for (const review of reviews) {
            assertActive(
              conn,
              review.selection,
              requirements(review, body.background)
            );
            await this.reviews.assertCurrent(tx, conn, review);
            const postingId = review.selection.posting_id;
            // A pending request or an uncertain write blocks overlapping effects even with a different key.
            const pending = await tx.bossAttempt.count({
              where: {
                posting_id: postingId,
                batch: { user_id: user },
                state: {
                  in: ['queued', 'checking', 'started', 'unknown', 'conflict'],
                },
              },
            });
            if (pending) {
              throwHttpError(409, '此岗位有在途或待核实动作，请先查看原结果');
            }
            const attempt = await tx.bossAttempt.create({
              data: {
                batch_id: batch.id,
                posting_id: postingId,
                command: review,
                effect_key: effect(conn.account_id, review),
                state: 'queued',
                ...(body.background
                  ? {
                      notices: { create: { revision: 1, available_at: start } },
                    }
                  : {}),
              },
            });
            if (!body.background) {
              id = attempt.id;
            }
          }
          return id;
        },
        { timeout: 15000 }
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throwHttpError(409, '该岗位已有相同动作，请核实原记录');
      }
      throw error;
    }
    if (single) {
      await this.execute(single, 1);
    }
  }

  private async claim(
    id: string,
    revision: number
  ): Promise<Claim | undefined> {
    const found = await this.db.bossAttempt.findUnique({
      where: { id },
      select: { batch: { select: { user_id: true } } },
    });
    if (!found) {
      return;
    }
    const user = found.batch.user_id;
    return this.db.$transaction(async (tx) => {
      await lockOwner(tx, user);
      const row = await tx.bossAttempt.findFirst({
        where: { id, revision, state: 'queued', started_at: null },
        include: { batch: { include: { connection: true } } },
      });
      if (!row) {
        return;
      }
      const batch = row.batch;
      const conn = batch.connection;
      const now = new Date();
      if (batch.starts_at > now || conn.paused) {
        return;
      }
      const lease = randomUUID();
      const review = parseContractInput('BossReview', row.command);
      if (
        batch.ends_at <= now ||
        conn.expires_at <= now ||
        conn.revoked_at ||
        conn.grant_id !== batch.grant_id
      ) {
        await tx.bossAttempt.update({
          where: { id },
          data: {
            state: 'skipped',
            reason: '执行窗口或授权已失效',
            effect_key: null,
          },
        });
        return;
      }
      await tx.bossAttempt.update({
        where: { id },
        data: {
          state: 'checking',
          lease_id: lease,
          lease_end: new Date(now.getTime() + LEASE_MS),
        },
      });
      return {
        user,
        id,
        revision,
        review,
        lease,
        background: batch.background,
        control: conn.revision,
      };
    });
  }

  private async begin(
    tx: Tx,
    claim: Claim
  ): Promise<
    { account: string; deadline: string; gateway: string } | undefined
  > {
    const { user, id, review, lease, revision } = claim;
    await lockOwner(tx, user);
    const row = await tx.bossAttempt.findFirst({
      where: {
        id,
        revision,
        state: 'checking',
        lease_id: lease,
        started_at: null,
      },
      include: { batch: { include: { connection: true } } },
    });
    if (!row) {
      return;
    }
    const batch = row.batch;
    const conn = batch.connection;
    const scopes = requirements(review, batch.background);
    assertActive(
      conn,
      { grant_id: batch.grant_id, revision: claim.control },
      scopes
    );
    if (
      conn.gateway_key !== this.adapter.gatewayKey ||
      !scopes.every((s) => this.adapter.enabled(s))
    ) {
      throwHttpError(403, '渠道操作已关闭');
    }
    if (review.selection.resume_id) {
      await tx.$queryRaw`SELECT id FROM resumes WHERE id=${review.selection.resume_id} AND user_id=${user} FOR SHARE`;
    }
    await this.reviews.assertCurrent(tx, conn, review);
    const now = new Date();
    if (
      batch.starts_at > now ||
      batch.ends_at <= now ||
      !row.lease_end ||
      row.lease_end <= now
    ) {
      throwHttpError(409, '窗口或租约已到期');
    }
    const reserved = await tx.bossBatch.updateMany({
      where: {
        id: batch.id,
        used_count: { lt: batch.max_count },
        reserved_fen: { lte: batch.max_fen - review.fee_fen },
      },
      data: {
        used_count: { increment: 1 },
        reserved_fen: { increment: review.fee_fen },
      },
    });
    if (!reserved.count) {
      throwHttpError(409, '额度已不足');
    }
    // Durable point of no return: a crash from here on permits verification, never another write.
    const started = await tx.bossAttempt.updateMany({
      where: {
        id,
        revision,
        state: 'checking',
        lease_id: lease,
        lease_end: { gt: now },
        started_at: null,
      },
      data: {
        state: 'started',
        started_at: now,
        reason: '等待渠道核实',
        lease_id: null,
        lease_end: null,
      },
    });
    if (!started.count) {
      throwHttpError(409, '租约已变化，停止执行');
    }
    return {
      account: conn.account_id,
      deadline: batch.ends_at.toISOString(),
      gateway: conn.gateway_key,
    };
  }

  async execute(id: string, revision: number): Promise<void> {
    const claim = await this.claim(id, revision);
    if (!claim) {
      return;
    }
    const { user, review } = claim;
    const { selection, posting } = review;
    let accepted:
      { account: string; deadline: string; gateway: string } | undefined;
    try {
      const current = await this.reviews.preview(
        user,
        { ...selection, revision: claim.control },
        claim.background
      );
      if (current.digest !== review.digest) {
        throwHttpError(409, '原确认内容已变化');
      }
      accepted = await this.db.$transaction((tx) => this.begin(tx, claim));
    } catch {
      await this.db.bossAttempt.updateMany({
        where: {
          id,
          revision,
          state: 'checking',
          lease_id: claim.lease,
          started_at: null,
        },
        data: {
          state: 'skipped',
          reason: '无法核实授权、目标、材料、费用或时限，请重审',
          effect_key: null,
          lease_id: null,
          lease_end: null,
        },
      });
      return;
    }
    if (!accepted) {
      return;
    }
    try {
      const result = await this.adapter.call(
        'act',
        {
          subject: user,
          account_id: accepted.account,
          attempt_id: id,
          deadline: accepted.deadline,
          background: claim.background,
          external_id: posting.external_id,
          source_version: posting.source_version,
          recipient_id: posting.recipient_id,
          action: selection.action,
          message: selection.message,
          greeting: review.greeting,
          attachment_id: review.attachment_id,
          attachment_version: review.attachment_version,
          automatic_delivery: review.automatic_delivery,
          max_fee_fen: review.fee_fen,
        },
        'BossResult',
        accepted.gateway
      );
      await this.receipts.accept(user, id, result);
    } catch {
      await this.db.bossAttempt.updateMany({
        where: { id, state: 'started' },
        data: {
          state: 'unknown',
          reason: '调用结果未知，请核查原动作，系统不会重发',
        },
      });
    }
  }
}
