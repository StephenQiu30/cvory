"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Archive, Copy, Download, FileText, Pencil, Share2, Trash2 } from "lucide-react";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import { PaperPreview } from "@/components/preview/paper-preview";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { ItemActions } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CVORY_CONTRACT_VERSION,
  hasVisibleResumeContent,
  isDateRangeInverted,
} from "@/lib/contract/contract";
import { loadAccountDraft, type ResumeRow } from "@/lib/storage/account-drafts";
import { getTemplatePreset } from "@/lib/templates/presets";

interface ResumeCardProps {
  draft: ResumeRow;
  busy: boolean;
  onRename: () => void;
  onDuplicate: () => void;
  onBackup: () => void;
  onDelete: () => void;
  onError: (message: string | null) => void;
}

export function ResumeCard({
  draft,
  busy,
  onRename,
  onDuplicate,
  onBackup,
  onDelete,
  onError,
}: ResumeCardProps) {
  const { content, remote_id: remoteId, owner_id: owner, version } = draft;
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
    if (
      content?.sections.some(
        (section) =>
          section.visible &&
          section.items.some((item) =>
            isDateRangeInverted(item.start_month, item.end_month, item.is_current)
          )
      )
    ) {
      onError("请先在编辑器更正经历的起止月份，再下载。");
      return false;
    }
    return true;
  }
  return (
    <Card ref={card} role="listitem" size="sm" className="@container">
      <CardContent className="grid grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] items-start gap-x-3 gap-y-2">
        <Link
          href={href}
          tabIndex={-1}
          aria-label={`打开${title}的封面`}
          className="bg-muted block aspect-[210/297] w-full min-w-0 overflow-hidden rounded-sm @min-[27rem]:row-span-2"
        >
          {content && printable ? (
            <div inert aria-hidden="true">
              <PaperPreview templateId={draft.template_id} content={content} linkProfiles={false} />
            </div>
          ) : !content && !failed ? (
            <Skeleton className="size-full" />
          ) : (
            <div className="text-muted-foreground flex size-full flex-col items-center justify-center gap-2 p-2 text-center">
              <FileText className="size-5" aria-hidden="true" />
              <CardDescription>{failed ? "封面未载入" : "空白简历"}</CardDescription>
            </div>
          )}
        </Link>
        <div className="flex min-w-0 flex-col justify-between gap-3 self-stretch">
          <div className="flex flex-col gap-1">
            <CardTitle role="heading" aria-level={3} id={titleId}>
              <Link className="line-clamp-2 [overflow-wrap:anywhere]" title={title} href={href}>
                {title}
              </Link>
            </CardTitle>
            <CardDescription>
              {template.name} · {status}
            </CardDescription>
          </div>
          <CardDescription>
            更新于{" "}
            <time dateTime={draft.updated_at} className="tabular-nums">
              {updated}
            </time>
          </CardDescription>
          {failed && !content && (
            <Button
              variant="link"
              size="sm"
              className="self-start px-0"
              onClick={() => setAttempt((n) => n + 1)}
            >
              重试封面
            </Button>
          )}
        </div>
        <ItemActions
          className="col-span-2 flex-wrap justify-end gap-1 @min-[27rem]:col-span-1 @min-[27rem]:justify-start"
          role="group"
          aria-label={`${title}的操作`}
        >
          <Button asChild variant="ghost" size="icon" title="只读分享">
            <Link href={`${href}?panel=share`} aria-label="只读分享">
              <Share2 />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="复制为新岗位稿"
            title="复制为新岗位稿"
            disabled={busy}
            onClick={onDuplicate}
          >
            <Copy />
          </Button>
          {content ? (
            <ResumeExportButton
              compact
              snapshot={{
                title,
                template_id: draft.template_id,
                contract_version: CVORY_CONTRACT_VERSION,
                content: content as unknown as API.ResumeContent,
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
          <Button
            variant="ghost"
            size="icon"
            aria-label="重命名"
            title="重命名"
            disabled={busy}
            onClick={onRename}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="导出 JSON 备份"
            title="导出私人 JSON 备份"
            disabled={busy}
            onClick={onBackup}
          >
            <Archive />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="删除草稿"
            title="删除草稿"
            disabled={busy}
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        </ItemActions>
      </CardContent>
    </Card>
  );
}
