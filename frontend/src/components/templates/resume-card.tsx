"use client";

import { Heading, Text } from "@/components/ui/typeset";
import { IconButton } from "@/components/shared/icon-button";
import { SpotlightCard } from "@/components/shared/spotlight-card";
import { useToast } from "@/components/shared/notifications";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BriefcaseBusiness, Copy, Download, FileText, Pencil, Share2, Trash2 } from "lucide-react";
import { PaperCover } from "@/components/preview/paper-frame";
import { MoreActions } from "@/components/shared/action-menu";
import { DraftMenuItems, DraftStatus } from "@/components/shared/draft-controls";
import { Timestamp } from "@/components/shared/timestamp";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import { PaperPreview } from "@/components/preview/paper-preview";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import { Skeleton } from "@/components/ui/skeleton";
import { CVORY_CONTRACT_VERSION, hasVisibleResumeContent } from "@/lib/contract/contract";
import { proofread } from "@/lib/storage/authoring";
import { loadAccountDraft, type ResumeRow } from "@/lib/storage/account-drafts";
import { getTemplatePreset } from "@/lib/templates/presets";

interface ResumeCardProps {
  compact: boolean;
  recent: boolean;
  draft: ResumeRow;
  busy: boolean;
  onRename: (button: HTMLButtonElement | null) => void;
  onDuplicate: () => void;
  onDelete: (button: HTMLButtonElement | null) => void;
}

export function ResumeCard({
  draft,
  compact,
  recent,
  busy,
  onRename,
  onDuplicate,
  onDelete,
}: ResumeCardProps) {
  const { content, remote_id: remoteId, owner_id: owner, version } = draft;
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [failedRequest, setFailedRequest] = useState("");
  const requestKey = `${remoteId}/${version}/${attempt}`;
  const failed = failedRequest === requestKey;
  useEffect(() => {
    if (content || !owner || !remoteId || !card.current) return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void loadAccountDraft(owner, remoteId, controller.signal).catch(() => {
        if (!controller.signal.aborted) setFailedRequest(requestKey);
      });
    });
    observer.observe(card.current);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [content, owner, remoteId, requestKey]);

  const href = `/resume/${remoteId ?? draft.id}`;
  const title = draft.title || "未命名简历";
  const titleId = `draft-title-${draft.id}`;
  const printable = !!content && hasVisibleResumeContent(content);
  const template = getTemplatePreset(draft.template_id);
  const toast = useToast();
  function validateExport() {
    if (!printable) {
      toast.info("简历还没有内容", "请至少填写一项可见内容后再下载。");
      return false;
    }
    const issue = content && proofread(content).find((i) => i.blocking);
    if (issue) {
      toast.error("请先打开简历修正后再下载", issue.message);
      return false;
    }
    return true;
  }
  const menu = (
    <MoreActions
      compact={false}
      ref={menuTrigger}
      label={title + "的更多操作"}
      title="更多操作"
      disabled={busy}
    >
      <DropdownMenuGroup>
        <DropdownMenuItem onSelect={() => onRename(menuTrigger.current)}>
          <Pencil />
          重命名
        </DropdownMenuItem>
        <DraftMenuItems onDuplicate={onDuplicate} />
        {remoteId && !draft.pending_sync && (
          <DropdownMenuItem asChild>
            <Link href={"/career?resume=" + remoteId}>
              <BriefcaseBusiness />
              求职准备
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(menuTrigger.current)}>
          <Trash2 />
          删除草稿
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </MoreActions>
  );
  const actions = (
    <>
      <Button asChild variant="ghost" size="icon" className="mobile-icon">
        <Link href={href + "?panel=share"} aria-label="只读分享" title="只读分享">
          <Share2 />
        </Link>
      </Button>
      {content ? (
        <ResumeExportButton
          compact
          snapshot={{
            title,
            template_id: draft.template_id,
            contract_version: CVORY_CONTRACT_VERSION,
            content,
          }}
          beforeExport={validateExport}
        />
      ) : (
        <IconButton disabled label="下载简历" title="请等待简历内容载入">
          <Download />
        </IconButton>
      )}
    </>
  );
  const cover = (
    <PaperCover
      size="draft"
      href={href}
      label={"打开" + title + "的封面"}
      badge={content && !printable && "空白简历"}
    >
      {content ? (
        <PaperPreview templateId={draft.template_id} content={content} linkProfiles={false} />
      ) : !failed ? (
        <Skeleton className="size-full" />
      ) : (
        <div className="text-foreground/75 flex size-full flex-col items-center justify-center gap-2 pb-4 text-sm">
          <FileText className="size-5" aria-hidden="true" />
          <Text as="span">封面未载入</Text>
        </div>
      )}
    </PaperCover>
  );
  const retry = failed && !content && (
    <Button
      variant="link"
      size="sm"
      className="mobile-control"
      onClick={() => setAttempt((n) => n + 1)}
    >
      重试加载
    </Button>
  );
  const name = (
    <Link href={href} title={title} className="block min-h-6 truncate leading-6">
      {title}
    </Link>
  );
  return (
    <Card
      ref={card}
      role="listitem"
      aria-labelledby={titleId}
      size="sm"
      className={cn(
        "group/draft focus-within:ring-foreground/25 hover:ring-foreground/25 min-w-0 gap-3 p-3 transition-shadow",
        compact &&
          "grid grid-cols-[5rem_minmax(0,1fr)] items-center sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:gap-5"
      )}
    >
      <div
        className={cn("bg-muted/65 relative rounded-lg", compact ? "p-2" : "p-4")}
        onPointerEnter={(event) => setHovered(event.pointerType === "mouse")}
        onPointerLeave={() => setHovered(false)}
      >
        {cover}
        {!compact && hovered && <SpotlightCard cover />}
      </div>
      <div className="grid min-w-0 gap-2 px-1">
        <div className="flex items-center gap-2">
          <Heading as="h2" id={titleId} className="min-w-0 flex-1 text-base font-semibold">
            {name}
          </Heading>
          {!compact && menu}
        </div>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <Text as="span">{template.name}</Text>
          <Timestamp value={draft.updated_at} />
        </div>
        <DraftStatus draft={draft} />
        {retry}
      </div>
      <div
        className={cn(
          "flex items-center gap-1",
          compact ? "max-sm:col-span-full max-sm:border-t max-sm:pt-2" : "mt-auto border-t pt-3"
        )}
      >
        {!compact && (
          <IconButton label="复制为独立稿" onClick={onDuplicate} disabled={busy}>
            <Copy />
          </IconButton>
        )}
        <Button
          asChild
          variant={recent ? "default" : "outline"}
          className={cn("mobile-control", compact ? "mr-auto sm:mr-2" : "order-last ml-auto")}
        >
          <Link href={href}>
            <Pencil data-icon="inline-start" />
            {compact && !recent ? "编辑简历" : "继续编辑"}
          </Link>
        </Button>
        {actions}
        {compact && menu}
      </div>
    </Card>
  );
}
