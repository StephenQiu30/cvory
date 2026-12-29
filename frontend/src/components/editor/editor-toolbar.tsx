"use client";
import { ButtonGroup } from "@/components/ui/button-group";
import { EditionDialog } from "./edition-dialog";
import { edition } from "@/lib/storage/authoring";
import { useRef, useState } from "react";

import { motion } from "@/components/motion/presets";
import { IconButton } from "@/components/shared/icon-button";
import FadeContent from "@/components/react-bits/FadeContent";
import {
  ArrowLeft,
  ChevronDown,
  CircleAlert,
  Cloud,
  CloudAlert,
  RefreshCw,
  FileCheck2,
  FileUp,
  History,
  LayoutTemplate,
  PanelLeftOpen,
  Redo2,
  RotateCcw,
  Share2,
  SquareCode,
  Undo2,
} from "lucide-react";
import { MoreActions } from "@/components/shared/action-menu";
import { DraftMenuItems, DraftStatus } from "@/components/shared/draft-controls";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { SheetTrigger } from "@/components/ui/sheet";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { SiteBrand } from "@/components/layout/brand-mark";
import { ThemeMenu } from "@/components/layout/theme-menu";
import type { useEditorDocument } from "./use-editor-document";
import type { useAuthoring } from "./use-authoring";

interface Props {
  state: ReturnType<typeof useEditorDocument>;
  editor: ReturnType<typeof useAuthoring>;
  onBack: () => void;
  onRefresh?: () => void;
  showSectionTrigger: boolean;
  onTrial: () => void;
  onExport: () => void;
  onMarkdown: () => void;
  onImport: (trigger: HTMLElement | null) => void;
  undo: (forward: boolean) => void;
  copy: () => void;
  reset?: () => void;
}
export function EditorToolbar({
  state,
  editor,
  onBack,
  onRefresh,
  showSectionTrigger,
  onTrial,
  onExport,
  onMarkdown,
  onImport,
  undo,
  copy,
  reset,
}: Props) {
  const { history, doc, authSession, cloudSyncState, unsaved, saveIssue } = state;
  const { pending, guard } = editor;
  const importButton = useRef<HTMLButtonElement>(null);
  const [versions, setVersions] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  return (
    <>
      <IconButton label="返回我的简历" onClick={onBack}>
        <ArrowLeft />
      </IconButton>
      {showSectionTrigger && (
        <SheetTrigger asChild>
          <IconButton compact label="展开章节栏">
            <PanelLeftOpen />
          </IconButton>
        </SheetTrigger>
      )}
      <div className="mr-1 hidden min-[1081px]:flex">
        <SiteBrand />
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start min-[821px]:flex-row min-[821px]:items-center min-[821px]:gap-2">
        <Button
          variant="ghost"
          size="sm"
          title={doc.title}
          className="max-w-full min-w-0 min-[821px]:max-w-[min(55%,22rem)]"
          aria-label={"修改稿名，" + doc.title}
          onClick={() => guard(() => editor.openPrompt({ kind: "name", value: doc.title }))}
        >
          <span className="truncate">{doc.title}</span>
          <ChevronDown data-icon="inline-end" />
        </Button>
        <div className="max-w-full min-w-0 pl-2 min-[821px]:pl-0">
          {saveIssue ? (
            <Popover
              onOpenChange={(open) => {
                if (open) state.dismissSaveToast();
              }}
            >
              <PopoverTrigger asChild>
                <Button type="button" size="xs" variant="outline">
                  <CircleAlert aria-hidden className="text-destructive" />
                  未保存
                  <ChevronDown aria-hidden />
                </Button>
              </PopoverTrigger>
              <PopoverContent collisionPadding={12} aria-label="恢复未保存的修改">
                <PopoverHeader>
                  <PopoverTitle>修改未保存，请保留此页</PopoverTitle>
                  <PopoverDescription>{saveIssue}</PopoverDescription>
                </PopoverHeader>
                <div className="flex gap-2">
                  <PopoverPrimitive.Close asChild>
                    <Button size="sm" className="mobile-control" onClick={state.retry}>
                      重试保存
                    </Button>
                  </PopoverPrimitive.Close>
                </div>
              </PopoverContent>
            </Popover>
          ) : !pending && onRefresh ? (
            <Button
              variant="outline"
              size="xs"
              onClick={onRefresh}
              title="未能读取最新云端版本，点击重试"
            >
              <RefreshCw data-icon="inline-start" />
              本机缓存 v{doc.version}
            </Button>
          ) : !pending &&
            authSession &&
            (doc.pending_sync || cloudSyncState === "pending") &&
            cloudSyncState !== "saving" ? (
            <Button
              variant="outline"
              size="xs"
              onClick={state.retrySync}
              title={cloudSyncState === "conflict" ? "重新核对云端版本" : "立即重试同步"}
            >
              {cloudSyncState === "conflict" ? (
                <CloudAlert data-icon="inline-start" />
              ) : (
                <RefreshCw data-icon="inline-start" />
              )}
              {cloudSyncState === "conflict" ? "版本冲突" : "待同步"}
            </Button>
          ) : (
            <FadeContent {...motion.feedback} replayKey={pending ? "trial" : "document"}>
              <DraftStatus
                draft={doc}
                trial={!!pending}
                syncing={cloudSyncState === "saving"}
                showVersion
              />
            </FadeContent>
          )}
        </div>
      </div>
      <ButtonGroup data-editor-history="" aria-label="编辑历史">
        <IconButton
          label="撤销"
          disabled={!!pending || !history.canUndo}
          onClick={() => undo(false)}
        >
          <Undo2 />
        </IconButton>
        <IconButton
          compact
          label="重做"
          className="hidden min-[821px]:inline-flex"
          disabled={!!pending || !history.canRedo}
          onClick={() => undo(true)}
        >
          <Redo2 />
        </IconButton>
      </ButtonGroup>
      <Button
        ref={importButton}
        variant="ghost"
        className="hidden min-[821px]:inline-flex"
        onClick={() => onImport(importButton.current)}
      >
        <FileUp data-icon="inline-start" />
        导入简历
      </Button>
      <Button variant="outline" className="hidden min-[821px]:inline-flex" onClick={onTrial}>
        <LayoutTemplate data-icon="inline-start" />
        试换模板
      </Button>
      <Button className="mobile-control" onClick={onExport}>
        <FileCheck2 className="hidden min-[821px]:block" data-icon="inline-start" />
        <span className="hidden min-[821px]:inline">校对并导出</span>
        <span className="min-[821px]:hidden">导出</span>
      </Button>
      <MoreActions ref={menuButton} compact={false} label="更多文档操作">
        <DropdownMenuGroup>
          <DropdownMenuItem
            className="min-[821px]:hidden"
            onSelect={() => onImport(menuButton.current)}
          >
            <FileUp />
            导入简历
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-[821px]:hidden"
            onSelect={() => undo(true)}
            disabled={!!pending || !history.canRedo}
          >
            <Redo2 />
            重做
          </DropdownMenuItem>
          <DropdownMenuItem className="min-[821px]:hidden" onSelect={onTrial}>
            <LayoutTemplate />
            试换模板
          </DropdownMenuItem>
          {!authSession && (
            <DropdownMenuItem disabled={unsaved} onSelect={() => guard(state.login)}>
              <Cloud />
              登录同步
            </DropdownMenuItem>
          )}
          <DropdownMenuItem disabled={unsaved} onSelect={() => guard(state.share)}>
            <Share2 />
            分享
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={onMarkdown}>
            <SquareCode />
            {editor.markdown === null ? "切换到 Markdown" : "切换到表单"}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={unsaved} onSelect={() => guard(() => setVersions(true))}>
            <History />
            本机版本
          </DropdownMenuItem>
          <DraftMenuItems onDuplicate={() => guard(copy)} />
          {reset && (
            <DropdownMenuItem onSelect={() => guard(reset)}>
              <RotateCcw />
              重置示例
            </DropdownMenuItem>
          )}
          <ThemeMenu submenu />
        </DropdownMenuGroup>
      </MoreActions>
      {versions && (
        <EditionDialog
          doc={doc}
          onClose={() => setVersions(false)}
          onRestore={(snapshot) => {
            if (
              unsaved ||
              !history.change((prev) => ({ ...prev, ...edition(snapshot) }), false, "恢复前")
            )
              return false;
            editor.commit({ sectionId: "basics" });
            state.toast.success("已恢复版本，可撤销。");
            return true;
          }}
        />
      )}
    </>
  );
}
