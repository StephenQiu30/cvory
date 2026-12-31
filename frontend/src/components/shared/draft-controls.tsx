import { Text } from "@/components/ui/typeset";
import { Copy, CloudCheck, Check } from "lucide-react";

import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { LocalResumeDocument } from "@/lib/contract/contract";
import { formatTimestamp } from "./timestamp";

type Draft = Pick<LocalResumeDocument, "updated_at" | "remote_id" | "pending_sync">;

export function DraftStatus({
  draft,
  trial,
  syncing,
}: {
  draft: Draft;
  trial?: boolean;
  syncing?: boolean;
}) {
  const pending = draft.pending_sync;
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
    <Text
      as="span"
      role="status"
      muted
      size="xs"
      className="flex min-w-0 items-center gap-1"
      title={trial ? "确认添加后才会保存" : formatTimestamp(draft.updated_at, true)}
    >
      {saved &&
        (draft.remote_id ? (
          <CloudCheck className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <Check className="size-3.5 shrink-0" aria-hidden />
        ))}
      <Text as="span" className="truncate">
        {label}
      </Text>
    </Text>
  );
}

export function DraftMenuItems({ onDuplicate }: { onDuplicate: () => void }) {
  return (
    <DropdownMenuItem onSelect={onDuplicate}>
      <Copy />
      复制为独立稿
    </DropdownMenuItem>
  );
}
