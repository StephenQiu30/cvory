import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  type ApiSchemas,
  type ResumeSnapshot,
  filterVisibleSnapshot,
  parseContractInput,
  throwHttpError,
} from '../../common';
import { PrismaService } from '../../core';
import { Prisma, type CareerRecord } from '../../generated/prisma/client';
import { ResumesService, toResumeSnapshot } from '../resumes';

export function retentionDays(): number {
  const days = Number(process.env.CAREER_RETENTION_DAYS);
  return Number.isInteger(days) && days >= 1 && days <= 365 ? days : 0;
}

function manualAction(
  status: string
): ApiSchemas['CareerRecord']['manual_action'] {
  if (status === 'reported') {
    return 'submitted';
  }
  return status === 'pending' ? 'uncertain' : 'none';
}

function progress(
  input: ApiSchemas['CareerCreate'] | ApiSchemas['CareerUpdate']
): Pick<
  CareerRecord,
  | 'next_action'
  | 'responsible'
  | 'due'
  | 'status'
  | 'manual_action'
  | 'acted_at'
> {
  if (
    input.next_action === undefined ||
    input.responsible === undefined ||
    input.due === undefined ||
    input.status === undefined
  ) {
    throwHttpError(422, '请完整提交跟进进度');
  }
  const action = input.manual_action ?? manualAction(input.status);
  const at = input.acted_at ? new Date(input.acted_at) : null;
  if (
    (action !== manualAction(input.status) &&
      !(action === 'contacted' && input.status === 'prepared')) ||
    (at &&
      (action === 'none' ||
        !Number.isFinite(at.getTime()) ||
        at.getTime() > Date.now()))
  ) {
    throwHttpError(422, '请核对本人记录的动作、状态和实际发生时间');
  }
  return {
    manual_action: action,
    acted_at: at,
    next_action: input.next_action.trim(),
    responsible: input.responsible.trim(),
    due: input.due.trim(),
    status: input.status,
  };
}

function present(
  row: Omit<CareerRecord, 'attachment'>
): ApiSchemas['CareerRecord'] {
  const { status } = row;
  const action = row.manual_action ?? manualAction(status);
  if (
    action !== 'none' &&
    action !== 'contacted' &&
    action !== 'submitted' &&
    action !== 'uncertain'
  ) {
    throwHttpError(500, '本人记录动作异常');
  }
  if (status !== 'reported' && status !== 'pending' && status !== 'prepared') {
    throwHttpError(500, '机会记录状态异常');
  }
  return {
    record_id: row.id,
    packet: parseContractInput('CareerPacket', row.packet),
    version: row.version,
    created_at: row.created_at.toISOString(),
    expires_at: row.expires_at.toISOString(),
    has_attachment: row.has_attachment,
    channel_confirmed: row.receipt_key !== null,
    manual_action: action,
    ...(row.acted_at ? { acted_at: row.acted_at.toISOString() } : {}),
    status,
    next_action: row.next_action,
    responsible: row.responsible,
    due: row.due,
    paused: row.paused,
    agreements: row.agreements.map((entry) =>
      parseContractInput('CareerAgreement', entry)
    ),
  };
}

/** A retained packet is independent of the live draft. The public API accepts self-reports only. */
@Injectable()
export class RecordsService {
  constructor(
    private readonly db: PrismaService,
    private readonly resumes: ResumesService
  ) {}

  async list(userId: string): Promise<ApiSchemas['CareerRecords']> {
    const rows = await this.db.careerRecord.findMany({
      where: { user_id: userId, expires_at: { gt: new Date() } },
      omit: { attachment: true },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    });
    return { retention_days: retentionDays(), items: rows.map(present) };
  }

  async save(
    userId: string,
    body: ApiSchemas['CareerCreate']
  ): Promise<ApiSchemas['CareerRecord']> {
    const days = retentionDays();
    if (!days || days !== body.retention_days) {
      throwHttpError(409, '留存政策已变化，请重新核对');
    }
    const { packet, record_id: id } = body;
    if (
      (packet.boss_target && packet.channel !== 'BOSS 直聘') ||
      !packet.company.trim() ||
      !packet.role.trim() ||
      Boolean(packet.resume_id) !== Boolean(packet.expected_version)
    ) {
      throwHttpError(422, '请核对公司、岗位及附件版本');
    }
    const previous = await this.db.careerRecord.findUnique({ where: { id } });
    if (previous) {
      if (
        previous.user_id !== userId ||
        previous.expires_at <= new Date() ||
        !isDeepStrictEqual(previous.packet, packet)
      ) {
        throwHttpError(409, '记录标识已使用，请刷新机会列表');
      }
      return present(previous);
    }
    let attachment: ResumeSnapshot | undefined;
    if (packet.resume_id) {
      const source = await this.resumes.findOwnedOrThrow(
        userId,
        packet.resume_id
      );
      if (source.version !== packet.expected_version) {
        throwHttpError(409, '附件已变化，请重新核对');
      }
      attachment = filterVisibleSnapshot(toResumeSnapshot(source));
    }
    try {
      return present(
        await this.db.careerRecord.create({
          data: {
            id,
            user_id: userId,
            packet,
            attachment,
            has_attachment: !!attachment,
            ...progress(body),
            paused: body.paused,
            expires_at: new Date(Date.now() + days * 86400000),
          },
        })
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        // A concurrent retry can win between the first lookup and the insert.
        const saved = await this.db.careerRecord.findFirst({
          where: { id, user_id: userId, expires_at: { gt: new Date() } },
          omit: { attachment: true },
        });
        if (saved && isDeepStrictEqual(saved.packet, packet)) {
          return present(saved);
        }
        throwHttpError(409, '该记录已保存，请刷新机会列表');
      }
      throw error;
    }
  }

  /**
   * Only for a previously authenticated channel adapter. There is no browser or provider endpoint.
   * A record UUID is one immutable packet and one attempt. Public self-reports cannot mint receipts.
   */
  async acknowledge(receipt: {
    attempt: string;
    reference: string;
    channel: string;
    company: string;
    team: string;
    role: string;
    recipient: string;
  }): Promise<boolean> {
    if (!receipt.reference.trim() || !receipt.channel.trim()) {
      return false;
    }
    const row = await this.db.careerRecord.findFirst({
      where: { id: receipt.attempt, expires_at: { gt: new Date() } },
      select: { packet: true, receipt_key: true },
    });
    if (!row) {
      return false;
    }
    const packet = parseContractInput('CareerPacket', row.packet);
    if (
      receipt.channel !== packet.channel ||
      receipt.company !== packet.company ||
      receipt.team !== packet.team ||
      receipt.role !== packet.role ||
      receipt.recipient !== packet.recipient
    ) {
      return false;
    }
    const key = createHash('sha256')
      .update(JSON.stringify([receipt.channel, receipt.reference]))
      .digest('hex');
    if (row.receipt_key) {
      return row.receipt_key === key;
    }
    try {
      const { count } = await this.db.careerRecord.updateMany({
        where: {
          id: receipt.attempt,
          receipt_key: null,
          expires_at: { gt: new Date() },
        },
        data: { receipt_key: key, version: { increment: 1 } },
      });
      if (count === 1) {
        return true;
      }
      return !!(await this.db.careerRecord.count({
        where: {
          id: receipt.attempt,
          receipt_key: key,
          expires_at: { gt: new Date() },
        },
      }));
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return false;
      }
      throw error;
    }
  }

  async attachment(userId: string, id: string): Promise<ResumeSnapshot> {
    const row = await this.db.careerRecord.findFirst({
      where: { id, user_id: userId, expires_at: { gt: new Date() } },
      select: { attachment: true },
    });
    if (!row?.attachment) {
      throwHttpError(404, '当时的附件未留存或已移除');
    }
    return parseContractInput('ExportSnapshotRequest', row.attachment);
  }

  async update(
    userId: string,
    id: string,
    body: ApiSchemas['CareerUpdate']
  ): Promise<ApiSchemas['CareerRecord']> {
    const where = {
      id,
      user_id: userId,
      version: body.expected_version,
      expires_at: { gt: new Date() },
    };
    const data: Prisma.CareerRecordUpdateManyMutationInput = {
      version: { increment: 1 },
    };
    switch (body.operation) {
      case 'pause':
        if (body.paused === undefined) {
          throwHttpError(422, '请确认待办是否暂停');
        }
        data.paused = body.paused;
        break;
      case 'detach':
        data.attachment = Prisma.DbNull;
        data.has_attachment = false;
        break;
      case 'progress': {
        const next = progress(body);
        const previous = await this.db.careerRecord.findFirst({
          where,
          select: { due: true, next_action: true, responsible: true },
        });
        // The same version predicate fences the append and the progress update.
        if (previous?.due && previous.due !== next.due) {
          data.agreements = {
            push: { ...previous, changed_at: new Date().toISOString() },
          };
        }
        Object.assign(data, next);
        break;
      }
    }
    const rows = await this.db.careerRecord.updateManyAndReturn({
      where: { ...where, expires_at: { gt: new Date() } },
      data,
      omit: { attachment: true },
    });
    const saved = rows.at(0);
    if (!saved) {
      throwHttpError(409, '记录已变化或已清理，请刷新后重新核对');
    }
    return present(saved);
  }

  async delete(userId: string, id: string, version: string): Promise<void> {
    if (!/^[1-9]\d{0,9}$/.test(version) || Number(version) > 2147483647) {
      throwHttpError(422, '请核对记录版本');
    }
    const { count } = await this.db.careerRecord.deleteMany({
      where: { id, user_id: userId, version: Number(version) },
    });
    if (!count) {
      throwHttpError(409, '记录已变化或已清理，请刷新后重新核对');
    }
  }
}
