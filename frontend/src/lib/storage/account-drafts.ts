import {
  deleteResumeApiResumesResumeIdDelete,
  duplicateResumeApiResumesResumeIdDuplicatePost,
  getResumeDetailApiResumesResumeIdGet,
} from "@/api/resumes";
import { getStoredAuthSession } from "@/lib/auth-session";
import {
  CVORY_CONTRACT_VERSION,
  resumeJsonBackupSchema,
  visibleAvatarUrl,
  type LocalResumeDocument,
} from "@/lib/contract/contract";
import { readAllDrafts, writeAllDrafts } from "./draft-cache";
import {
  copyDraftTitle,
  deleteLocalDraft,
  duplicateLocalDraft,
  generateStableId,
  getLocalDraftById,
  renameLocalDraft,
  saveLocalDraft,
} from "./local-drafts";
import { flushPendingDraft } from "./sync-draft";

export type ResumeRow = Pick<
  LocalResumeDocument,
  | "id"
  | "title"
  | "template_id"
  | "updated_at"
  | "version"
  | "remote_id"
  | "pending_sync"
  | "owner_id"
> & { avatar: string; content?: LocalResumeDocument["content"] };

export function listRows(
  drafts: readonly LocalResumeDocument[],
  summaries: readonly API.ResumeListItem[],
  owner?: string
): ResumeRow[] {
  const rows = new Map<string, ResumeRow>();
  for (const draft of drafts) {
    rows.set(draft.remote_id ?? draft.id, {
      ...draft,
      avatar: visibleAvatarUrl(draft.content.basics),
    });
  }
  for (const remote of summaries) {
    const existing = rows.get(remote.id);
    if (existing?.pending_sync || (existing && existing.version > remote.version)) continue;
    rows.set(remote.id, {
      ...remote,
      id: existing?.id ?? remote.id,
      remote_id: remote.id,
      owner_id: owner,
      avatar: remote.avatar_url ?? "",
      content:
        existing?.owner_id === owner && existing?.version === remote.version
          ? existing.content
          : undefined,
    });
  }
  return Array.from(rows.values()).sort(
    (a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)
  );
}

export function assertAccount(owner: string) {
  if (getStoredAuthSession()?.user.id !== owner)
    throw new Error("登录账号已变更，请重新打开简历。");
}

/** An authenticated list proves ownership for older caches that predate owner_id. */
export function reconcileAccountList(
  owner: string,
  summaries: readonly API.ResumeListItem[],
  known: readonly LocalResumeDocument[]
) {
  assertAccount(owner);
  const ids = new Set(summaries.map((s) => s.id));
  const drafts = readAllDrafts();
  const reconciled = drafts.flatMap((draft) => {
    if (!draft.remote_id) return [draft];
    if (!draft.owner_id && ids.has(draft.remote_id)) return [{ ...draft, owner_id: owner }];
    if (
      draft.owner_id === owner &&
      !ids.has(draft.remote_id) &&
      !draft.pending_sync &&
      known.some(
        (before) =>
          before.id === draft.id &&
          before.version === draft.version &&
          before.updated_at === draft.updated_at
      )
    )
      return [];
    return [draft];
  });
  if (reconciled.length !== drafts.length || reconciled.some((draft, i) => draft !== drafts[i])) {
    if (!writeAllDrafts(reconciled)) throw new Error("本机缓存更新失败。");
  }
}

function cacheDetail(owner: string, remote: API.ResumeDetailResponse): LocalResumeDocument {
  assertAccount(owner);
  const existing = readAllDrafts().find(
    (draft) => draft.remote_id === remote.id && (!draft.owner_id || draft.owner_id === owner)
  );
  const doc: LocalResumeDocument =
    existing && (existing.pending_sync || existing.version > remote.version)
      ? { ...existing, owner_id: owner }
      : {
          id: existing?.id ?? remote.id,
          remote_id: remote.id,
          owner_id: owner,
          title: remote.title,
          template_id: remote.template_id,
          content: remote.content as unknown as LocalResumeDocument["content"],
          contract_version: CVORY_CONTRACT_VERSION,
          version: remote.version,
          updated_at: remote.updated_at,
          share_enabled: remote.share_enabled,
          share_token: remote.share_token,
        };
  if (!saveLocalDraft(doc)) throw new Error("本机空间不足，无法缓存账号稿。");
  return doc;
}

/** Compare the editable contract only. FastAPI emits null for absent optional overrides. */
export function matchesClaimReceipt(local: LocalResumeDocument, remote: API.ResumeDetailResponse) {
  const left = resumeJsonBackupSchema.safeParse(local);
  const right = resumeJsonBackupSchema.safeParse(remote);
  const normalize = (value: unknown) => JSON.stringify(value, (_, field) => field ?? undefined);
  return left.success && right.success && normalize(left.data) === normalize(right.data);
}

export async function loadAccountDraft(owner: string, remoteId: string, signal?: AbortSignal) {
  assertAccount(owner);
  const response = await getResumeDetailApiResumesResumeIdGet({ resume_id: remoteId }, { signal });
  signal?.throwIfAborted();
  return cacheDetail(owner, response);
}

// A pre-owner_id bookmark may contain the original client ID. Only the owning API response unlocks it.
export function remoteIdForEditor(id: string, owner: string) {
  if (getStoredAuthSession()?.user.id !== owner) return null;
  const stored = readAllDrafts().find(
    (doc) => doc.id === id && (!doc.owner_id || doc.owner_id === owner)
  );
  return stored?.remote_id ?? (/^[a-f0-9]{32}$/i.test(id) ? id : null);
}

export async function readRow(row: ResumeRow) {
  if (row.remote_id && row.owner_id) {
    assertAccount(row.owner_id);
    const cached = getLocalDraftById(row.remote_id);
    if (cached && (cached.pending_sync || cached.version >= row.version)) return cached;
    return loadAccountDraft(row.owner_id, row.remote_id);
  }
  const draft = getLocalDraftById(row.id);
  if (!draft) throw new Error("简历已移除，请刷新列表。");
  return draft;
}

export async function renameRow(row: ResumeRow, title: string) {
  if (!row.remote_id) {
    if (!renameLocalDraft(row.id, title)) throw new Error("简历已移除。");
    return;
  }
  const doc = await readRow(row);
  if (
    !saveLocalDraft({
      ...doc,
      title,
      updated_at: new Date().toISOString(),
      pending_sync: generateStableId("edit"),
    })
  )
    throw new Error("无法保存名称，请重试。");
  await flushPendingDraft(doc.id);
}

export async function duplicateRow(row: ResumeRow) {
  if (row.remote_id && row.owner_id) {
    assertAccount(row.owner_id);
    const cached = getLocalDraftById(row.remote_id);
    if (cached?.pending_sync) await flushPendingDraft(cached.id);
    assertAccount(row.owner_id);
    const copy = await duplicateResumeApiResumesResumeIdDuplicatePost(
      { resume_id: row.remote_id },
      { title: copyDraftTitle(row.title) }
    );
    assertAccount(row.owner_id);
    return copy.id;
  }
  const copy = duplicateLocalDraft(row.id);
  if (!copy) throw new Error("简历已移除。");
  return copy.id;
}

export async function deleteRow(row: ResumeRow) {
  if (row.remote_id && row.owner_id) {
    assertAccount(row.owner_id);
    await deleteResumeApiResumesResumeIdDelete({ resume_id: row.remote_id });
    assertAccount(row.owner_id);
  }
  deleteLocalDraft(row.id);
}
