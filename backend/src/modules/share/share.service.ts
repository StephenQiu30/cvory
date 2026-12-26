import { Injectable } from '@nestjs/common';
import {
  filterVisibleSnapshot,
  type ResumeSnapshot,
  throwHttpError,
} from '../../common';
import { PrismaService, requireFeature } from '../../core';
import { toResumeSnapshot } from '../resumes';

export interface PublicResumeView extends ResumeSnapshot {
  updated_at: Date;
}

/**
 * Serves read-only public resume views with hidden fields and sections stripped.
 */
@Injectable()
export class ShareService {
  constructor(private readonly prisma: PrismaService) {}

  async getPublicResume(shareToken: string): Promise<PublicResumeView> {
    await requireFeature(this.prisma, 'sharing');
    const row = await this.prisma.resume.findUnique({
      where: {
        share_token: shareToken,
        share_enabled: true,
        deleted_at: null,
      },
    });
    if (!row) {
      throwHttpError(404, '分享链接不存在或已关闭');
    }
    return {
      ...filterVisibleSnapshot(toResumeSnapshot(row)),
      updated_at: row.updated_at,
    };
  }
}
