import { withDraftWrite } from "./draft-cache";
import { DraftError } from "@/lib/storage/draft-error";
import {
  deleteResumeApiResumesResumeIdDelete,
  duplicateResumeApiResumesResumeIdDuplicatePost,
  getResumeDetailApiResumesResumeIdGet,
} from "@/api/resumes";
import { getStoredAuthSession } from "@/lib/auth-session";
import {
  resumeJsonBackupSchema,
  visibleAvatarUrl,
  type LocalResumeDocument,
} from "@/lib/contract/contract";
import { readAllDrafts, mutateDrafts } from "./draft-cache";
import {
  copyDraftTitle,
  deleteLocalDraft,
  duplicateLocalDraft,
  generateStableId,
  getLocalDraftById,
  renameLocalDraft,
  saveLocalDraft,
  sameStoredDraft,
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
> & { base?: LocalResumeDocument; avatar: string; content?: LocalResumeDocument["content"] };

export function listRows(
  drafts: readonly LocalResumeDocument[],
  summaries: readonly API.ResumeListItem[],
  owner?: string
): ResumeRow[] {
  const rows = new Map<string, ResumeRow>();
  for (const draft of drafts) {
    rows.set(draft.remote_id ?? draft.id, {
      ...draft,
      base: draft,
      avatar: visibleAvatarUrl(draft.content.basics),
    });
  }
  for (const remote of summaries) {
    const existing = rows.get(remote.id);
    if (existing?.pending_sync || (existing && existing.version > remote.version)) continue;
    rows.set(remote.id, {
      ...remote,
      base: existing?.base,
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
    throw new DraftError("登录账号已变更，请重新打开简历。");
}

/** Remove only confirmed deletions from the signed-in owner’s unchanged cache. */
export function reconcileAccountList(
  owner: string,
  summaries: readonly API.ResumeListItem[],
  known: readonly LocalResumeDocument[]
) {
  assertAccount(owner);
  const ids = new Set(summaries.map((s) => s.id));
  if (
    !mutateDrafts((drafts) => {
      const reconciled = drafts.filter(
        (draft) =>
          !draft.remote_id ||
          draft.owner_id !== owner ||
          ids.has(draft.remote_id) ||
          draft.pending_sync ||
          !known.some((before) => sameStoredDraft(before, draft))
      );
      return reconciled.length === drafts.length ? drafts : reconciled;
    })
  )
    throw new DraftError("本机缓存更新失败。");
}

function cacheDetail(owner: string, remote: API.ResumeDetailResponse): LocalResumeDocument {
  assertAccount(owner);
  const drafts = readAllDrafts();
  const existing = drafts.find(
    (draft) => draft.remote_id === remote.id && draft.owner_id === owner
  );
  const doc: LocalResumeDocument =
    existing && (existing.pending_sync || existing.version > remote.version)
      ? existing
      : {
          id:
            existing?.id ??
            (drafts.some((draft) => draft.id === remote.id)
              ? generateStableId("draft")
              : remote.id),
          named_editions: existing?.named_editions,
          previous_edition: existing?.previous_edition,
          remote_id: remote.id,
          owner_id: owner,
          ...resumeJsonBackupSchema.parse(remote),
          version: remote.version,
          updated_at: remote.updated_at,
          share_enabled: remote.share_enabled,
          share_token: remote.share_token,
        };
  if (!saveLocalDraft(doc, existing)) throw new DraftError("本机空间不足，无法缓存账号稿。");
  return doc;
}

/** Compare the editable contract only. The API emits null for absent optional overrides. */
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
  return withDraftWrite(() => {
    signal?.throwIfAborted();
    return cacheDetail(owner, response);
  });
}

export async function readRow(row: ResumeRow) {
  if (row.remote_id && row.owner_id) {
    assertAccount(row.owner_id);
    const cached = getLocalDraftById(row.remote_id);
    if (cached && (cached.pending_sync || cached.version >= row.version)) return cached;
    return loadAccountDraft(row.owner_id, row.remote_id);
  }
  const draft = getLocalDraftById(row.id);
  if (!draft) throw new DraftError("简历已移除，请刷新列表。");
  return draft;
}

// Rows carry the immutable snapshot shown when the confirmation opened.
function verifyTarget(row: ResumeRow) {
  if (row.owner_id) assertAccount(row.owner_id);
  const live = getLocalDraftById(row.remote_id ?? row.id) ?? undefined;
  if (
    !sameStoredDraft(live, row.base) ||
    (!row.remote_id && !live) ||
    (live &&
      (live.remote_id !== row.remote_id || live.owner_id !== row.owner_id || live.id !== row.id))
  )
    throw new DraftError("稿件已变化，请重新核对后再操作。");
  return live;
}
export async function renameRow(row: ResumeRow, title: string) {
  const original = verifyTarget(row);
  if (!row.remote_id) {
    if (original) await withDraftWrite(() => renameLocalDraft(original, title));
    return;
  }
  const doc = await readRow(row);
  if (
    doc.version !== row.version ||
    doc.title !== row.title ||
    doc.pending_sync !== row.pending_sync ||
    (original?.version === row.version && !sameStoredDraft(doc, original))
  )
    throw new DraftError("稿件已变化，请重新核对后再操作。");
  if (
    !(await withDraftWrite(() =>
      saveLocalDraft(
        {
          ...doc,
          title,
          updated_at: new Date().toISOString(),
          pending_sync: generateStableId("edit"),
        },
        doc
      )
    ))
  )
    throw new DraftError("稿件已变化或保存失败，请刷新后重试。");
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
  const copy = await withDraftWrite(() => duplicateLocalDraft(row.id));
  if (!copy) throw new DraftError("简历已移除。");
  return copy.id;
}

export async function deleteRow(row: ResumeRow) {
  const original = verifyTarget(row);
  if (original?.pending_sync) throw new DraftError("请先打开简历完成同步，再确认删除。");
  if (row.remote_id && row.owner_id) {
    assertAccount(row.owner_id);
    await deleteResumeApiResumesResumeIdDelete({
      resume_id: row.remote_id,
      expected_version: row.version,
    });
    assertAccount(row.owner_id);
  }
  if (original) await withDraftWrite(() => deleteLocalDraft(original));
}
