"use client";
import {
  ArrowLeft,
  CheckCheck,
  ChevronDown,
  Cloud,
  Copy,
  Ellipsis,
  FileCheck2,
  FileJson,
  LayoutTemplate,
  PenLine,
  Redo2,
  RotateCcw,
  Share2,
  SquareCode,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { BrandMark } from "@/components/layout/brand-mark";
import { ThemeMenu } from "@/components/layout/theme-menu";
import type { useEditorDocument } from "./use-editor-document";
import type { useAuthoring } from "./use-authoring";

interface Props {
  state: ReturnType<typeof useEditorDocument>;
  editor: ReturnType<typeof useAuthoring>;
  onBack: () => void;
  onTrial: () => void;
  onExport: () => void;
  onMarkdown: () => void;
  undo: (forward: boolean) => void;
  copy: () => void;
  reset?: () => void;
}
export function EditorToolbar({
  state,
  editor,
  onBack,
  onTrial,
  onExport,
  onMarkdown,
  undo,
  copy,
  reset,
}: Props) {
  const { history, doc, authSession, status, unsaved } = state;
  const { pending, guard, feedback } = editor;
  const trial = !!pending && !unsaved;
  const saved = !unsaved && !doc.pending_sync && status !== "同步中…";
  const message = trial ? "试填未保存" : saved && feedback ? feedback : status;
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="返回我的简历"
        title="返回我的简历"
        onClick={onBack}
      >
        <ArrowLeft />
      </Button>
      <div className="mr-1 hidden items-center gap-2 font-semibold min-[1081px]:flex">
        <BrandMark />
        简序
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
        <span
          className="text-muted-foreground flex max-w-full min-w-0 items-center gap-1 pl-2 text-xs min-[821px]:pl-0"
          role="status"
          title={trial ? "确认添加后才会保存" : new Date(doc.updated_at).toLocaleString("zh-CN")}
        >
          {trial ? (
            <PenLine className="size-3.5 shrink-0" aria-hidden />
          ) : (
            saved && <CheckCheck className="size-3.5 shrink-0" aria-hidden />
          )}
          <span className="truncate">{message}</span>
        </span>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label="撤销"
          title="撤销"
          disabled={!!pending || !history.canUndo}
          onClick={() => undo(false)}
        >
          <Undo2 />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="重做"
          title="重做"
          className="hidden min-[821px]:inline-flex"
          disabled={!!pending || !history.canRedo}
          onClick={() => undo(true)}
        >
          <Redo2 />
        </Button>
      </div>
      <Button
        variant="outline"
        size="lg"
        className="hidden min-[821px]:inline-flex"
        onClick={onTrial}
      >
        <LayoutTemplate data-icon="inline-start" />
        试换模板
      </Button>
      <Button size="lg" className="max-[820px]:min-h-11" onClick={onExport}>
        <FileCheck2 className="hidden min-[821px]:block" data-icon="inline-start" />
        <span className="hidden min-[821px]:inline">校对并导出</span>
        <span className="min-[821px]:hidden">导出</span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="更多文档操作" title="更多文档操作">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuGroup>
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
            <DropdownMenuItem disabled={unsaved} onSelect={() => guard(state.sync)}>
              <Cloud />
              {authSession ? "同步云端" : "登录同步"}
            </DropdownMenuItem>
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
            <DropdownMenuItem onSelect={() => guard(copy)}>
              <Copy />
              复制为独立稿
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={state.backup}>
              <FileJson />
              备份 JSON
            </DropdownMenuItem>
            {reset && (
              <DropdownMenuItem onSelect={() => guard(reset)}>
                <RotateCcw />
                重置示例
              </DropdownMenuItem>
            )}
            <ThemeMenu submenu />
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
