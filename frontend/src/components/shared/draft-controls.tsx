import { Copy, FileJson } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { LocalResumeDocument } from "@/lib/contract/contract";
import { formatTimestamp } from "./timestamp";

type Draft = Pick<LocalResumeDocument, "updated_at" | "remote_id" | "pending_sync">;

export function DraftStatus({
  draft,
  trial,
  syncing,
  conflict,
}: {
  draft: Draft;
  trial?: boolean;
  syncing?: boolean;
  conflict?: boolean;
}) {
  const pending = conflict || draft.pending_sync;
  const saved = !trial && !syncing && !pending;
  const label = trial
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
      title={trial ? "确认添加后才会保存" : formatTimestamp(draft.updated_at, true)}
    >
      <span className="truncate">{label}</span>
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
