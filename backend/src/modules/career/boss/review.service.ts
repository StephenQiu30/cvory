import { Injectable } from '@nestjs/common';
import {
  type ApiSchemas,
  filterVisibleSnapshot,
  throwHttpError,
} from '../../../common';
import { PrismaService } from '../../../core';
import type { BossConnection } from '../../../generated/prisma/client';
import { toResumeSnapshot } from '../../resumes';
import { BossAdapter, digest, type Capability } from './adapter';
import { BossConnectionService } from './connection.service';
import { candidate, assertActive, type Tx } from './policy';
import { MATCH_VERSION } from './matching';

export type Review = ApiSchemas['BossReview'];
type Selection = ApiSchemas['BossSelection'];

export function requirements(
  review: Review,
  background: boolean
): Capability[] {
  const scopes: Capability[] = ['read', 'verify', review.selection.action];
  if (background) {
    scopes.push('batch');
  }
  if (review.automatic_delivery) {
    scopes.push('send');
  }
  return scopes;
}
export function effect(account: string, review: Review): string {
  const action = review.automatic_delivery ? 'send' : review.selection.action;
  return digest([
    account,
    review.posting.external_id,
    review.posting.recipient_id,
    action,
  ]);
}
@Injectable()
export class BossReviewService {
  constructor(
    private readonly db: PrismaService,
    private readonly adapter: BossAdapter,
    private readonly access: BossConnectionService
  ) {}

  async preview(
    user: string,
    selection: Selection,
    background = false
  ): Promise<Review> {
    const connection = await this.db.bossConnection.findUnique({
      where: { user_id: user },
    });
    const scopes: Capability[] = ['read', 'verify', selection.action];
    if (background) {
      scopes.push('batch');
    }
    assertActive(connection, selection, scopes);
    const { posting, material } = await this.snapshot(
      this.db,
      connection,
      selection
    );
    await this.access.verifyAccess(connection, scopes);
    const inspection = await this.adapter.call(
      'inspect',
      {
        subject: user,
        account_id: connection.account_id,
        external_id: posting.external_id,
        recipient_id: posting.recipient_id,
        action: selection.action,
        snapshot_digest: material,
        background,
      },
      'BossInspection',
      connection.gateway_key
    );
    const open = selection.action === 'open';
    const expires = Math.min(
      Date.parse(inspection.expires_at),
      connection.expires_at.getTime()
    );
    if (
      !inspection.permitted ||
      !inspection.history_clear ||
      inspection.account_id !== connection.account_id ||
      inspection.action !== selection.action ||
      digest(inspection.posting) !== digest(posting) ||
      expires <= Date.now()
    ) {
      throwHttpError(
        409,
        '无法确认岗位、收件人、操作权限或既有沟通，请重新同步并核实'
      );
    }
    if (
      open &&
      ((inspection.greeting === 'custom') !==
        Boolean(selection.message.trim()) ||
        (inspection.greeting !== 'custom' && selection.message))
    ) {
      throwHttpError(
        409,
        inspection.greeting === 'custom'
          ? '请先填写要发送的招呼语'
          : '平台不接受自定义问候，请清空消息后再次核对'
      );
    }
    if (!open && (selection.message || inspection.greeting !== 'none')) {
      throwHttpError(422, '附件操作不能附带其他消息');
    }
    if (
      open &&
      (inspection.attachment_id ||
        inspection.attachment_version ||
        inspection.attachment_name ||
        inspection.snapshot_digest)
    ) {
      throwHttpError(409, '开聊时不允许附带简历');
    }
    if (
      !open &&
      (!inspection.attachment_id.trim() ||
        !inspection.attachment_version.trim() ||
        !inspection.attachment_name.trim() ||
        inspection.snapshot_digest !== material)
    ) {
      throwHttpError(409, '无法核实平台附件与选中稿件的对应关系');
    }
    if (
      inspection.automatic_delivery &&
      (selection.action !== 'request' ||
        !this.adapter.enabled('send') ||
        !connection.capabilities.includes('send'))
    ) {
      throwHttpError(403, '请求可能自动递交附件，请核对独立发送授权');
    }
    if (selection.action === 'send' && !inspection.can_receive) {
      throwHttpError(409, '暂未核实对方同意接收此附件');
    }
    const details = {
      selection,
      posting,
      greeting: inspection.greeting,
      attachment_id: inspection.attachment_id,
      attachment_version: inspection.attachment_version,
      attachment_name: inspection.attachment_name,
      automatic_delivery: inspection.automatic_delivery,
      fee_fen: inspection.fee_fen,
      expires_at: new Date(expires).toISOString(),
    };
    const review = {
      ...details,
      digest: this.fingerprint(connection, details, material),
    };
    // Read again after remote preflight. A concurrent stop or change invalidates the preview.
    const current = await this.db.bossConnection.findUnique({
      where: { user_id: user },
    });
    assertActive(current, selection, requirements(review, background));
    await this.assertCurrent(this.db, current, review);
    return review;
  }

  private fingerprint(
    conn: BossConnection,
    review: Omit<Review, 'digest'>,
    material: string
  ): string {
    // A pause/resume changes the control revision. A review still binds every material fact.
    return digest([
      MATCH_VERSION,
      conn.policy,
      conn.filters,
      material,
      { ...review.selection, revision: 0 },
      review.posting,
      review.attachment_id,
      review.attachment_version,
      review.attachment_name,
      review.automatic_delivery,
      review.greeting,
      review.fee_fen,
      review.expires_at,
    ]);
  }

  async assertCurrent(
    db: Tx,
    conn: BossConnection,
    review: Review
  ): Promise<void> {
    const { posting, material } = await this.snapshot(
      db,
      conn,
      review.selection
    );
    if (
      review.selection.grant_id !== conn.grant_id ||
      digest(posting) !== digest(review.posting) ||
      this.fingerprint(conn, review, material) !== review.digest ||
      Date.parse(review.expires_at) <= Date.now()
    ) {
      throwHttpError(409, '原预览已过期或发生变化，请重新核对');
    }
  }

  private async snapshot(
    db: Tx,
    conn: BossConnection,
    s: Selection
  ): Promise<{ posting: ApiSchemas['BossPosting']; material: string }> {
    const row = await db.bossPosting.findFirst({
      where: {
        user_id: conn.user_id,
        id: s.posting_id,
        version: s.posting_version,
      },
    });
    if (
      !row ||
      !conn.filters ||
      conn.last_error ||
      conn.sync_token ||
      !conn.last_sync
    ) {
      throwHttpError(409, '请完成岗位同步并核对当前版本');
    }
    const result = candidate(row, conn);
    if (!result.current || result.group !== 'priority') {
      throwHttpError(409, '仅允许确认满足全部条件的有效岗位');
    }
    // A retained self-report can veto a duplicate, never authorize or confirm it.
    // snapshot runs both at preview and immediately before reserving an effect.
    const overlap = await db.careerRecord.findFirst({
      where: {
        user_id: conn.user_id,
        expires_at: { gt: new Date() },
        packet: { path: ['boss_target', 'ref'], equals: row.external_id },
        OR: [
          { receipt_key: { not: null } },
          { status: { in: ['pending', 'reported'] } },
          {
            manual_action: {
              in:
                s.action === 'open'
                  ? ['contacted', 'submitted', 'uncertain']
                  : ['submitted', 'uncertain'],
            },
          },
        ],
      },
      select: { id: true },
    });
    if (overlap)
      throwHttpError(409, '同一岗位已有操作或待核实记录，请先核对跟进和原会话');
    let material = '';
    if (s.action === 'open') {
      if (s.resume_id || s.expected_version) {
        throwHttpError(422, '开聊和附件递交需分别确认');
      }
    } else {
      const resume = await db.resume.findFirst({
        where: {
          id: s.resume_id,
          user_id: conn.user_id,
          deleted_at: null,
          version: s.expected_version,
        },
      });
      if (!resume || !s.resume_id || !s.expected_version) {
        throwHttpError(409, '简历不可用或已换版，请重新确认');
      }
      material = digest(filterVisibleSnapshot(toResumeSnapshot(resume)));
    }
    return { posting: result.posting, material };
  }
}
