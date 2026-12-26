"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Archive, Copy, Download, Ellipsis, FileText, Pencil, Share2, Trash2 } from "lucide-react";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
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
  const status = draft.pending_sync ? "待同步" : remoteId ? "已同步" : "本机草稿";
  const modified = new Date(draft.updated_at);
  const updated = modified.toLocaleString("zh-CN", {
    year: modified.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          disabled={busy}
          ref={menuTrigger}
          aria-label={title + "的更多操作"}
          title="更多操作"
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => onRename(menuTrigger.current)}>
            <Pencil />
            重命名
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onDuplicate}>
            <Copy />
            复制为独立稿
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onBackup}>
            <Archive />
            导出 JSON 备份
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onSelect={() => onDelete(menuTrigger.current)}>
            <Trash2 />
            删除草稿
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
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
          <div className="ring-foreground/10 relative aspect-[16/10] overflow-hidden rounded-md ring-1">
            {content ? (
              <div inert aria-hidden>
                <PaperPreview
                  templateId={draft.template_id}
                  content={content}
                  showPlaceholders={!printable}
                  linkProfiles={false}
                />
              </div>
            ) : !failed ? (
              <Skeleton className="size-full" />
            ) : (
              <div className="text-foreground/75 flex size-full flex-col items-center justify-center gap-2 pb-4 text-sm">
                <FileText className="size-5" aria-hidden="true" />
                <span>封面未载入</span>
              </div>
            )}
            {content && !printable && (
              <Badge variant="secondary" className="absolute right-2 bottom-2">
                空白简历
              </Badge>
            )}
            <Link
              href={href}
              aria-label={"打开" + title + "的封面"}
              className="focus-visible:ring-ring absolute inset-0 rounded-lg focus-visible:ring-2 focus-visible:ring-inset"
            />
          </div>
        </CardContent>
      )}
      <CardHeader className="min-w-0">
        <CardTitle id={titleId} role="heading" aria-level={3} className="min-w-0">
          <Link href={href} title={title} className="block min-h-6 truncate leading-6">
            {title}
          </Link>
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{status}</Badge>
          <span>{template.name}</span>
          <time className="tabular-nums" dateTime={draft.updated_at}>
            {updated}
          </time>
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
