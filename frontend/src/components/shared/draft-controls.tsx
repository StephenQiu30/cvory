import { Copy, FileJson } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { LocalResumeDocument } from "@/lib/contract/contract";
import { formatTimestamp } from "./timestamp";

type Draft = Pick<LocalResumeDocument, "updated_at" | "remote_id" | "pending_sync">;

export function DraftStatus({
  draft,
  unsaved,
  trial,
  syncing,
  conflict,
  feedback,
}: {
  draft: Draft;
  unsaved?: boolean;
  trial?: boolean;
  syncing?: boolean;
  conflict?: boolean;
  feedback?: string;
}) {
  const pending = conflict || draft.pending_sync;
  const saved = !unsaved && !trial && !syncing && !pending;
  const label = unsaved
    ? "未保存"
    : trial
      ? "试填未保存"
      : syncing
        ? "同步中…"
        : pending
          ? "待同步"
          : draft.remote_id
            ? "已同步到云端"
            : "已保存到本机";
  return (
    <Badge
      role="status"
      className="max-w-full min-w-0"
      variant={saved ? "secondary" : "outline"}
      title={trial && !unsaved ? "确认添加后才会保存" : formatTimestamp(draft.updated_at, true)}
    >
      <span className="truncate">{saved && feedback ? feedback : label}</span>
    </Badge>
  );
}

export function DraftMenuItems({
  onDuplicate,
  onBackup,
}: {
  onDuplicate: () => void;
  onBackup: () => void;
}) {
  return (
    <>
      <DropdownMenuItem onSelect={onDuplicate}>
        <Copy />
        复制为独立稿
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onBackup}>
        <FileJson />
        备份 JSON
      </DropdownMenuItem>
    </>
  );
}
