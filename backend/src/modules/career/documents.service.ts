import { Injectable } from '@nestjs/common';
import {
  type ApiSchemas,
  throwHttpError,
  validateResumeContent,
} from '../../common';
import { PrismaService } from '../../core';
import type { Resume } from '../../generated/prisma/client';
import {
  ResumesService,
  toNewResumeDraftData,
  toResumeSnapshot,
} from '../resumes';
import { segments } from './segments';

function present(row: Resume): ApiSchemas['CareerDocument'] {
  return {
    resume_id: row.id,
    version: row.version,
    title: row.title,
    is_copy: Boolean(row.career_origin_id),
    segments: segments(validateResumeContent(row.content)).map(
      ({ target, label, text }) => ({ target, label, text })
    ),
  };
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly resumes: ResumesService,
    private readonly db: PrismaService
  ) {}

  async read(
    userId: string,
    id: string
  ): Promise<ApiSchemas['CareerDocument']> {
    return present(await this.resumes.findOwnedOrThrow(userId, id));
  }
  async source(
    userId: string,
    id: string,
    version: number,
    target: string
  ): Promise<string> {
    const row = await this.resumes.findOwnedOrThrow(userId, id);
    const selection = segments(validateResumeContent(row.content)).find(
      (item) => item.target === target
    );
    if (row.version !== version || !selection) {
      throwHttpError(409, '简历已变化，请重新选择原文');
    }
    return selection.text;
  }

  async copy(
    userId: string,
    body: ApiSchemas['CareerCopy']
  ): Promise<ApiSchemas['CareerDocument']> {
    if (!body.title.trim()) {
      throwHttpError(422, '请填写岗位稿名称');
    }
    const created = await this.db.$transaction(
      async (tx) => {
        // The version predicate and the snapshot must belong to the same read.
        const source = await tx.resume.findFirst({
          where: {
            id: body.resume_id,
            user_id: userId,
            deleted_at: null,
            version: body.expected_version,
          },
        });
        if (!source) {
          throwHttpError(409, '原稿已变化，请重新核对版本');
        }
        return tx.resume.create({
          data: {
            ...toNewResumeDraftData(userId, {
              ...toResumeSnapshot(source),
              title: body.title.trim(),
            }),
            career_origin_id: source.id,
          },
        });
      },
      { isolationLevel: 'Serializable' }
    );
    return present(created);
  }

  async edit(
    userId: string,
    id: string,
    body: ApiSchemas['CareerEdit']
  ): Promise<ApiSchemas['CareerDocument']> {
    const row = await this.resumes.findOwnedOrThrow(userId, id);
    if (!row.career_origin_id) {
      throwHttpError(409, '请先创建独立岗位副本');
    }
    const snapshot = toResumeSnapshot(row);
    const selected = segments(snapshot.content).find(
      (item) => item.target === body.target
    );
    if (
      !selected ||
      row.version !== body.expected_version ||
      selected.text !== body.original
    ) {
      throwHttpError(409, '原文或版本已变化，请重新比较');
    }
    const replacement = body.replacement.trim();
    if (!replacement || replacement === selected.text) {
      throwHttpError(422, '请填写不同的替换内容');
    }
    selected.replace(replacement);
    const saved = await this.resumes.save(userId, id, {
      ...snapshot,
      content: validateResumeContent(snapshot.content),
      expected_version: body.expected_version,
    });
    return {
      resume_id: id,
      title: saved.title,
      version: saved.version,
      is_copy: true,
      segments: segments(saved.content).map(({ target, label, text }) => ({
        target,
        label,
        text,
      })),
    };
  }
}
