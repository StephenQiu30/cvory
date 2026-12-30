import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  type ApiSchemas,
  generateId,
  type ResumeSnapshot,
  validateResumeContent,
  throwHttpError,
} from '../../common';
import { PrismaService, requireFeature } from '../../core';
import { Prisma, type Resume } from '../../generated/prisma/client';
import {
  type ResumeDetailRecord,
  type ResumeSummaryRecord,
  toNewResumeDraftData,
  toResumeDetail,
  toResumeSnapshot,
  toResumeWriteData,
} from './resume.mapper';

const MAX_DUPLICATE_BASE_TITLE_LENGTH = 116;
const SHARE_TOKEN_BYTE_LENGTH = 18;

export interface ResumeListResult {
  items: ResumeSummaryRecord[];
}

export interface ClaimResumeResult {
  resume: ResumeDetailRecord;
  already_claimed: boolean;
}

export interface ShareStateResult {
  id: string;
  share_enabled: boolean;
  share_token: string | null;
}

export interface DeleteResumeResult {
  id: string;
  deleted_at: Date;
}

/**
 * Manages resume persistence, optimistic concurrency updates, idempotent guest claims,
 * duplication, soft deletion, share toggle, and export snapshots.
 */
@Injectable()
export class ResumesService {
  constructor(private readonly prisma: PrismaService) {}

  async findOwnedOrThrow(userId: string, resumeId: string): Promise<Resume> {
    const row = await this.prisma.resume.findUnique({
      where: { id: resumeId },
    });
    if (!row) {
      throwHttpError(404, '简历稿件不存在');
    }
    if (row.user_id !== userId) {
      throwHttpError(403, '无权访问该简历稿件');
    }
    if (row.deleted_at) {
      throwHttpError(410, {
        code: 'DOC_DELETED',
        message: '该简历稿件已被删除',
        deleted_at: row.deleted_at,
      });
    }
    return row;
  }

  async getDetail(
    userId: string,
    resumeId: string
  ): Promise<ResumeDetailRecord> {
    const row = await this.findOwnedOrThrow(userId, resumeId);
    return toResumeDetail(row);
  }

  async listByOwner(userId: string): Promise<ResumeListResult> {
    const rows = await this.prisma.resume.findMany({
      where: { user_id: userId, deleted_at: null },
      orderBy: [{ updated_at: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        title: true,
        template_id: true,
        contract_version: true,
        version: true,
        share_enabled: true,
        share_token: true,
        created_at: true,
        updated_at: true,
        content: true,
      },
    });
    return {
      items: rows.map(({ content, ...summary }) => {
        // Prisma returns the JSON column as a whole. Never clone or walk sections for a cover.
        const raw =
          content && typeof content === 'object' && !Array.isArray(content)
            ? content.basics
            : undefined;
        const { basics } = validateResumeContent({ basics: raw, sections: [] });
        return {
          ...summary,
          share_token: summary.share_enabled ? summary.share_token : null,
          avatar_url:
            basics?.avatar_alignment === 'hidden'
              ? ''
              : (basics?.avatar_url ?? ''),
        };
      }),
    };
  }

  async create(
    userId: string,
    snapshot: ResumeSnapshot
  ): Promise<ResumeDetailRecord> {
    const created = await this.prisma.resume.create({
      data: toNewResumeDraftData(userId, snapshot),
    });
    return toResumeDetail(created);
  }

  async save(
    userId: string,
    resumeId: string,
    body: ApiSchemas['SaveResumeRequest']
  ): Promise<ResumeDetailRecord> {
    const updatedRows = await this.prisma.resume.updateManyAndReturn({
      where: {
        id: resumeId,
        user_id: userId,
        deleted_at: null,
        version: body.expected_version,
      },
      data: {
        ...toResumeWriteData(body),
        version: { increment: 1 },
      },
    });
    const saved = updatedRows.at(0);
    if (saved) {
      return toResumeDetail(saved);
    }
    return this.rejectConflict(userId, resumeId);
  }

  private async rejectConflict(
    userId: string,
    resumeId: string
  ): Promise<never> {
    const row = await this.findOwnedOrThrow(userId, resumeId);
    throwHttpError(409, {
      code: 'VERSION_CONFLICT',
      message: '该简历已在另一台设备更新，请先读取云端稿',
      current_version: row.version,
      updated_at: row.updated_at,
    });
  }

  async claim(
    userId: string,
    body: ApiSchemas['ClaimResumeRequest']
  ): Promise<ClaimResumeResult> {
    const claimKey = {
      user_id: userId,
      client_draft_id: body.client_draft_id.trim(),
    };
    const lookupClaim = () =>
      this.prisma.resumeClaim.findUnique({
        where: { user_id_client_draft_id: claimKey },
      });
    const loadExistingClaim = async (
      claimedResumeId: string
    ): Promise<ClaimResumeResult> => ({
      resume: toResumeDetail(
        await this.findOwnedOrThrow(userId, claimedResumeId)
      ),
      already_claimed: true,
    });

    const previousClaim = await lookupClaim();
    if (previousClaim) {
      return loadExistingClaim(previousClaim.resume_id);
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const draft = await tx.resume.create({
          data: toNewResumeDraftData(userId, body),
        });
        await tx.resumeClaim.create({
          data: {
            ...claimKey,
            id: generateId(),
            created_at: new Date(),
            resume_id: draft.id,
          },
        });
        return draft;
      });
      return { resume: toResumeDetail(created), already_claimed: false };
    } catch (error) {
      // Losing transactions roll back both rows. Only reuse an actual winning receipt.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const winner = await lookupClaim();
        if (winner) {
          return loadExistingClaim(winner.resume_id);
        }
      }
      throw error;
    }
  }

  async duplicate(
    userId: string,
    resumeId: string,
    title?: string | null
  ): Promise<ResumeDetailRecord> {
    const source = toResumeSnapshot(
      await this.findOwnedOrThrow(userId, resumeId)
    );
    const defaultTitle = `${Array.from(source.title)
      .slice(0, MAX_DUPLICATE_BASE_TITLE_LENGTH)
      .join('')}（副本）`;
    return this.create(userId, {
      ...source,
      title: title && title.length > 0 ? title : defaultTitle,
    });
  }

  async toggleShare(
    userId: string,
    resumeId: string,
    enabled: boolean
  ): Promise<ShareStateResult> {
    const row = await this.findOwnedOrThrow(userId, resumeId);
    if (enabled) {
      await requireFeature(this.prisma, 'sharing');
    }
    const token = enabled
      ? (row.share_token ??
        randomBytes(SHARE_TOKEN_BYTE_LENGTH).toString('base64url'))
      : null;
    const updatedRows = await this.prisma.resume.updateManyAndReturn({
      where: {
        id: resumeId,
        user_id: userId,
        deleted_at: null,
        share_token: row.share_token,
      },
      data: {
        share_enabled: enabled,
        share_token: token,
        updated_at: new Date(),
      },
    });
    if (updatedRows.length === 0) {
      throwHttpError(409, '分享状态已变化，请刷新重试');
    }
    return { id: resumeId, share_enabled: enabled, share_token: token };
  }

  async softDelete(
    userId: string,
    resumeId: string,
    expected: number
  ): Promise<DeleteResumeResult> {
    const deletedAt = new Date();
    const { count } = await this.prisma.$transaction(async (tx) => {
      const result = await tx.resume.updateMany({
        where: {
          id: resumeId,
          user_id: userId,
          deleted_at: null,
          version: expected,
        },
        data: {
          deleted_at: deletedAt,
          share_enabled: false,
          updated_at: deletedAt,
        },
      });
      if (result.count) {
        await tx.agentGrant.updateMany({
          where: { user_id: userId, resume_id: resumeId, revoked_at: null },
          data: { revoked_at: deletedAt },
        });
      }
      return result;
    });
    if (!count) {
      return this.rejectConflict(userId, resumeId);
    }
    return { id: resumeId, deleted_at: deletedAt };
  }

  async getExportSnapshot(
    userId: string,
    resumeId: string
  ): Promise<ResumeSnapshot> {
    return toResumeSnapshot(await this.findOwnedOrThrow(userId, resumeId));
  }
}
