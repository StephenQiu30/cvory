import {
  MAX_NAMED_EDITIONS,
  type LocalEdition,
  type LocalResumeDocument,
} from "@/lib/contract/contract";
import { edition, sameRevision } from "./authoring";
import { generateStableId, getLocalDraftById, saveLocalDraft } from "./local-drafts";

export function snapshotEdition(doc: LocalResumeDocument, name: string): LocalEdition {
  return {
    ...edition(doc),
    id: generateStableId("edition"),
    name,
    saved_at: new Date().toISOString(),
  };
}

// Saving a checkpoint never marks the current edition as edited or changes the cloud version.
export function updateEditions(
  base: LocalResumeDocument,
  action: { name: string } | { remove: string }
) {
  const live = getLocalDraftById(base.id);
  if (!live || !sameRevision(live, base)) return "稿件已更新，请重新打开备份记录。";
  const list = live.named_editions ?? [];
  let next: LocalResumeDocument;
  if ("name" in action) {
    const name = action.name.trim();
    if (!name || name.length > 40) return "请填写 1 至 40 个字符的备份名。";
    if (list.length >= MAX_NAMED_EDITIONS) return "命名备份已满，请先删除不再需要的备份。";
    next = { ...live, named_editions: [snapshotEdition(live, name), ...list] };
  } else {
    next =
      live.previous_edition?.id === action.remove
        ? { ...live, previous_edition: undefined }
        : { ...live, named_editions: list.filter((item) => item.id !== action.remove) };
  }
  return saveLocalDraft(next, live) ? null : "无法更新备份，请检查本机存储权限和剩余空间。";
}
