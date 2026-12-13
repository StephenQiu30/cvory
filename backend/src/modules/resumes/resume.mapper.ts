import {
  generateId,
  type ResumeContent,
  type ResumeSnapshot,
  validateResumeContent,
} from '../../common';
import type { Prisma, Resume } from '../../generated/prisma/client';

export interface ResumeDetailRecord {
  id: string;
  title: string;
  template_id: string;
  contract_version: number;
  version: number;
  share_enabled: boolean;
  share_token: string | null;
  content: ResumeContent;
  created_at: Date;
  updated_at: Date;
}

export interface ResumeSummaryRecord extends Omit<
  ResumeDetailRecord,
  'content'
> {
  avatar_url: string;
}

export interface ResumeWriteData {
  title: string;
  template_id: string;
  content: Prisma.InputJsonValue;
  contract_version: number;
  updated_at: Date;
}

export interface NewResumeDraftData extends ResumeWriteData {
  user_id: string;
  id: string;
  version: number;
  share_enabled: boolean;
  created_at: Date;
}

/**
 * Maps a persisted Prisma Resume row to the public-safe detail payload for its owner.
 */
export function toResumeDetail(row: Resume): ResumeDetailRecord {
  return {
    id: row.id,
    title: row.title,
    template_id: row.template_id,
    contract_version: row.contract_version,
    version: row.version,
    share_enabled: row.share_enabled,
    share_token: row.share_enabled ? row.share_token : null,
    content: validateResumeContent(row.content),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Maps a persisted Prisma Resume row to a portable resume snapshot.
 */
export function toResumeSnapshot(row: Resume): ResumeSnapshot {
  return {
    title: row.title,
    template_id: row.template_id as ResumeSnapshot['template_id'],
    contract_version: row.contract_version,
    content: validateResumeContent(row.content),
  };
}

/**
 * Extracts mutable fields from a validated snapshot for Prisma writes.
 */
export function toResumeWriteData(snapshot: ResumeSnapshot): ResumeWriteData {
  return {
    title: snapshot.title.trim(),
    template_id: snapshot.template_id,
    content: snapshot.content,
    contract_version: snapshot.contract_version,
    updated_at: new Date(),
  };
}

/**
 * Builds initial Prisma creation data for a newly created resume draft.
 */
export function toNewResumeDraftData(
  userId: string,
  snapshot: ResumeSnapshot
): NewResumeDraftData {
  return {
    ...toResumeWriteData(snapshot),
    user_id: userId,
    id: generateId(),
    version: 1,
    share_enabled: false,
    created_at: new Date(),
  };
}
