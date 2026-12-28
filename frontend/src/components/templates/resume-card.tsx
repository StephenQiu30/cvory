"use client";

import { SpotlightCard } from "@/components/shared/spotlight-card";
import { useToast } from "@/components/shared/notifications";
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
import { Item, ItemActions, ItemContent, ItemTitle } from "@/components/ui/item";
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
  onBackup: () => void;
  onDelete: (button: HTMLButtonElement | null) => void;
}

export function ResumeCard({
  draft,
  compact,
  recent,
  busy,
  onRename,
  onDuplicate,
  onBackup,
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
      <Button asChild variant="ghost" size="icon" className="max-[821px]:size-11">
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
          <span>封面未载入</span>
        </div>
      )}
    </PaperCover>
  );
  const retry = failed && !content && (
    <Button
      variant="link"
      size="sm"
      className="max-[821px]:min-h-11"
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
  const metadata = (
    <>
      <DraftStatus draft={draft} />
      <span>{template.name}</span>
      <Timestamp value={draft.updated_at} />
    </>
  );
  const edit = (
    <Button
      asChild
      variant={!compact ? "outline" : recent ? "default" : "ghost"}
      className="max-[821px]:min-h-11"
    >
      <Link href={href}>
        <Pencil data-icon="inline-start" />
        {compact && !recent ? "编辑简历" : "继续编辑"}
      </Link>
    </Button>
  );
  if (compact) {
    return (
      <Item ref={card} role="listitem" aria-labelledby={titleId} className="min-w-0 sm:gap-5">
        <div className="w-20 shrink-0 sm:w-28">{cover}</div>
        <ItemContent className="min-w-0 lg:grid lg:grid-cols-[minmax(0,1fr)_8rem_10rem] lg:items-center lg:gap-x-4">
          <ItemTitle className="w-full min-w-0">
            <h2 id={titleId} className="min-w-0">
              {name}
            </h2>
          </ItemTitle>
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-sm lg:contents">
            <span className="lg:row-start-2">{template.name}</span>
            <div className="flex lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <DraftStatus draft={draft} />
            </div>
            <div className="lg:col-start-3 lg:row-span-2 lg:row-start-1">
              <Timestamp value={draft.updated_at} />
            </div>
          </div>
          {retry}
        </ItemContent>
        <ItemActions className="max-[680px]:w-full max-[680px]:justify-end max-[821px]:[&_button]:size-11">
          <div className="mr-auto min-[680px]:mr-2">{edit}</div>
          {actions}
          {menu}
        </ItemActions>
      </Item>
    );
  }
  return (
    <Card ref={card} role="listitem" className="min-w-0">
      <CardContent>
        <div
          className="relative"
          onPointerEnter={(event) => setHovered(event.pointerType === "mouse")}
          onPointerLeave={() => setHovered(false)}
        >
          {cover}
          {hovered && <SpotlightCard cover />}
        </div>
      </CardContent>
      <CardHeader className="min-w-0">
        <CardTitle id={titleId} role="heading" aria-level={2} className="min-w-0">
          {name}
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-2">{metadata}</CardDescription>
        <CardAction className="max-[821px]:[&_button]:size-11">{menu}</CardAction>
      </CardHeader>
      {retry && <CardContent>{retry}</CardContent>}
      <CardFooter className="mt-auto justify-between gap-2">
        <div className="flex gap-1 max-[821px]:[&_button]:size-11">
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
        {edit}
      </CardFooter>
    </Card>
  );
}
