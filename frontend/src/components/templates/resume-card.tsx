"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Copy, Download, FileText, Pencil, Share2, Trash2 } from "lucide-react";
import { PaperCover } from "@/components/preview/paper-frame";
import { MoreActions } from "@/components/shared/action-menu";
import { DraftMenuItems, DraftStatus } from "@/components/shared/draft-controls";
import { Timestamp } from "@/components/shared/timestamp";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import { PaperPreview } from "@/components/preview/paper-preview";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardHeader,
  CardContent,
  CardDescription,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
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
  draft: ResumeRow;
  busy: boolean;
  onRename: (button: HTMLButtonElement | null) => void;
  onDuplicate: () => void;
  onBackup: () => void;
  onDelete: (button: HTMLButtonElement | null) => void;
  onError: (message: string | null) => void;
}

export function ResumeCard({
  draft,
  compact,
  busy,
  onRename,
  onDuplicate,
  onBackup,
  onDelete,
  onError,
}: ResumeCardProps) {
  const { content, remote_id: remoteId, owner_id: owner, version } = draft;
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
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
  function validateExport() {
    if (!printable) {
      onError("请至少填写一项可见内容后再下载。");
      return false;
    }
    const issue = content && proofread(content).find((i) => i.blocking);
    if (issue) {
      onError(issue.message + "。请打开简历修正后下载。");
      return false;
    }
    return true;
  }
  const menu = (
    <MoreActions ref={menuTrigger} label={title + "的更多操作"} title="更多操作" disabled={busy}>
      <DropdownMenuGroup>
        <DropdownMenuItem onSelect={() => onRename(menuTrigger.current)}>
          <Pencil />
          重命名
        </DropdownMenuItem>
        <DraftMenuItems onDuplicate={onDuplicate} onBackup={onBackup} />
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
      <Button asChild variant="ghost" size="icon">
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
          onError={onError}
        />
      ) : (
        <Button
          variant="ghost"
          size="icon"
          disabled
          aria-label="下载简历"
          title="请等待简历内容载入"
        >
          <Download />
        </Button>
      )}
    </>
  );
  return (
    <Card ref={card} role="listitem" size={compact ? "sm" : "default"} className="min-w-0">
      {!compact && (
        <CardContent>
          <PaperCover
            size="draft"
            href={href}
            label={"打开" + title + "的封面"}
            badge={content && !printable && "空白简历"}
          >
            {content ? (
              <PaperPreview
                templateId={draft.template_id}
                content={content}
                showPlaceholders={!printable}
                linkProfiles={false}
              />
            ) : !failed ? (
              <Skeleton className="size-full" />
            ) : (
              <div className="text-foreground/75 flex size-full flex-col items-center justify-center gap-2 pb-4 text-sm">
                <FileText className="size-5" aria-hidden="true" />
                <span>封面未载入</span>
              </div>
            )}
          </PaperCover>
        </CardContent>
      )}
      <CardHeader className="min-w-0">
        <CardTitle id={titleId} role="heading" aria-level={3} className="min-w-0">
          <Link href={href} title={title} className="block min-h-6 truncate leading-6">
            {title}
          </Link>
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-2">
          <DraftStatus draft={draft} />
          <span>{template.name}</span>
          <Timestamp value={draft.updated_at} />
        </CardDescription>
        <CardAction className="flex items-center gap-1">
          {compact && actions}
          {menu}
        </CardAction>
      </CardHeader>
      {failed && !content && (
        <CardContent>
          <Button variant="link" size="sm" onClick={() => setAttempt((n) => n + 1)}>
            重试加载
          </Button>
        </CardContent>
      )}
      {!compact && (
        <CardFooter className="mt-auto justify-between gap-2">
          <div className="flex gap-1">
            <Button
              size="icon"
              variant="ghost"
              title="复制为独立稿"
              aria-label="复制为独立稿"
              onClick={onDuplicate}
              disabled={busy}
            >
              <Copy />
            </Button>
            {actions}
          </div>
          <Button asChild variant="outline" className="max-[820px]:min-h-11">
            <Link href={href}>
              <Pencil data-icon="inline-start" />
              继续编辑
            </Link>
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
