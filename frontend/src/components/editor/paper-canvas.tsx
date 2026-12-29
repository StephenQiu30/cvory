"use client";
import { EditorCard } from "@/components/layout/editor-card";
import { ButtonGroup } from "@/components/ui/button-group";

import { IconButton } from "@/components/shared/icon-button";
import { useState, type ReactNode } from "react";
import { ArrowRight, Maximize2, Minimize2, Minus, Plus, RotateCcw, Scan, Type } from "lucide-react";
import { SectionHeading } from "@/components/layout/headings";
import { PaperFrame, PaperViewport } from "@/components/preview/paper-frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { paperSurface } from "@/components/layout/writing-surface";
import { PaperPreview } from "@/components/preview/paper-preview";
import {
  hasVisibleResumeContent,
  type ResumeContent,
  type SupportedTemplateId,
} from "@/lib/contract/contract";
import { hasStyleOverrides, resolveEffectiveStyle } from "@/lib/templates/presets";
import {
  PaperNavigation,
  usePaperPages,
  type PagePosition,
} from "@/components/preview/paper-navigation";
import { nextPaperAction, type PreviewSelection, type Selection } from "@/lib/storage/authoring";
import { cn } from "@/lib/utils";
import { TypographyControls, type UpdateStyle } from "./typography-controls";

interface CanvasProps {
  position: PagePosition;
  templateId: SupportedTemplateId;
  content: ResumeContent;
  example?: ResumeContent;
  showExample: boolean;
  onToggleExample: () => void;
  selection?: PreviewSelection;
  locate: (target: Selection) => void;
  correction: ReactNode;
  onCorrect: (target: Selection) => void;
  compact: boolean;
  focusMode: boolean;
  toggleFocus: () => void;
  adding: boolean;
  onUpdate: UpdateStyle;
  onScheme: (style: ResumeContent["style_overrides"]) => void;
  onReset: () => void;
  onFit: () => void;
  full: boolean;
  toggleFull: () => void;
  footer?: ReactNode;
}
export function PaperCanvas({
  position,
  templateId,
  content,
  example: emptyExample,
  showExample,
  onToggleExample,
  selection,
  locate,
  correction,
  onCorrect,
  compact,
  focusMode,
  toggleFocus,
  adding,
  onUpdate,
  onScheme,
  onReset,
  onFit,
  full,
  toggleFull,
  footer,
}: CanvasProps) {
  const [zoom, setZoom] = useState(100);
  const hasContent = !!selection || hasVisibleResumeContent(content);
  const [correcting, setCorrecting] = useState(false);
  // Clearing the last field must not swap in example text while typing.
  const editing = correcting && !!correction && !focusMode;
  const example = editing ? undefined : emptyExample;
  const sample = showExample ? example : undefined;
  const canCorrect = editing || (!!correction && !example && !focusMode && hasContent);
  const action = hasContent && !adding && !focusMode ? nextPaperAction(content) : undefined;
  const suggestion = action && (
    <Button
      variant="ghost"
      size="sm"
      className="text-foreground mobile-control min-w-0"
      onClick={() => locate(action.target)}
    >
      <span className="truncate">{action.label}</span>
      <ArrowRight data-icon="inline-end" />
    </Button>
  );
  const paperMode = !compact || full || focusMode || !hasContent;
  const { viewport, metrics, setMetrics, navigation } = usePaperPages(
    paperMode && hasContent,
    position
  );
  const pages = metrics?.pageCount ?? 1;
  const sideTools = compact && !example && !footer && !focusMode;
  const width = paperMode ? zoom : 100;
  const focusName = focusMode ? "退出专注预览" : "专注预览";
  const pageTools = paperMode && (!example || compact || focusMode) && (
    <div
      className={cn(
        "text-muted-foreground mx-auto flex min-h-9 w-full max-w-[210mm] shrink-0 items-center justify-between gap-2 text-xs",
        sideTools &&
          "min-[540px]:landscape:flex-col min-[540px]:landscape:justify-start min-[540px]:landscape:gap-0 min-[540px]:landscape:overflow-y-auto"
      )}
    >
      {hasContent ? (
        <PaperNavigation {...navigation} />
      ) : (
        <span>{sample ? "A4 · 版式示例" : "A4 · 空白简历"}</span>
      )}
      {hasContent && pages > 1 && !compact && !adding && !focusMode ? (
        <Button size="sm" variant="ghost" onClick={onFit}>
          <Minimize2 data-icon="inline-start" />
          试试排成一页
        </Button>
      ) : focusMode ? (
        <span className="hidden sm:inline">按 Esc 退出专注预览</span>
      ) : (
        !compact && suggestion
      )}
      <ButtonGroup aria-label="预览缩放">
        <IconButton disabled={zoom <= 60} label="缩小" onClick={() => setZoom(zoom - 10)}>
          <Minus />
        </IconButton>
        <Button
          variant="ghost"
          size="sm"
          className="mobile-control"
          title="适应宽度"
          aria-label={`${zoom}%，适应宽度`}
          onClick={() => setZoom(100)}
        >
          {zoom}%
        </Button>
        <IconButton disabled={zoom >= 160} label="放大" onClick={() => setZoom(zoom + 10)}>
          <Plus />
        </IconButton>
      </ButtonGroup>
    </div>
  );
  const PreviewPanel = compact || focusMode ? "section" : EditorCard;
  return (
    <PreviewPanel
      role="region"
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col",
        compact || focusMode ? "bg-muted/45 px-3 pt-2" : "p-3",
        sideTools &&
          "min-[540px]:landscape:grid min-[540px]:landscape:grid-cols-[10rem_minmax(0,1fr)] min-[540px]:landscape:grid-rows-[auto_auto_minmax(0,1fr)]"
      )}
      aria-label="实时纸面预览"
    >
      {!focusMode && (!compact || canCorrect) && (
        <div className="mx-auto flex min-h-10 w-full max-w-[210mm] shrink-0 items-center justify-between px-1 pb-1">
          <SectionHeading size="compact">实时预览</SectionHeading>
          {canCorrect && (
            <Button
              variant={editing ? "default" : "outline"}
              size="sm"
              className="mobile-control"
              aria-pressed={editing}
              onClick={() => setCorrecting((v) => !v)}
            >
              {editing ? "完成编辑" : "纸面编辑"}
            </Button>
          )}
        </div>
      )}
      {editing && (
        <EditorCard
          id="paper-correction"
          role="region"
          aria-label="纸面修改"
          className="bg-muted mx-auto my-2 max-h-[30dvh] w-full max-w-[210mm] shrink-0 overflow-auto p-3 shadow-none min-[540px]:max-[821px]:landscape:max-h-[42dvh]"
        >
          {correction}
        </EditorCard>
      )}
      <div
        className={cn(
          "@container/paper-tools mx-auto flex min-h-10 w-full max-w-[210mm] shrink-0 items-center justify-between gap-1 py-1",
          sideTools && "min-[540px]:landscape:flex-col",
          editing && compact && "hidden"
        )}
      >
        {focusMode ? (
          <SectionHeading size="compact">专注预览</SectionHeading>
        ) : compact && example ? (
          <span className="text-sm font-medium">{sample ? "版式示例" : "我的简历"}</span>
        ) : compact && suggestion ? (
          suggestion
        ) : compact ? (
          <span className="text-muted-foreground pl-1 text-xs">
            {hasContent ? "点正文即可修改" : "空白简历"}
          </span>
        ) : (
          <>
            <TypographyControls
              compact
              style={resolveEffectiveStyle(templateId, content.style_overrides)}
              overrides={content.style_overrides}
              onScheme={onScheme}
              onUpdate={onUpdate}
            />
            <IconButton
              label="恢复默认排版"
              onClick={onReset}
              disabled={!hasStyleOverrides(content.style_overrides)}
            >
              <RotateCcw />
            </IconButton>
          </>
        )}
        {compact && example && !focusMode ? (
          <Button variant="outline" className="min-h-11" onClick={onToggleExample}>
            {sample ? "查看空白稿" : "查看版式示例"}
          </Button>
        ) : compact && !focusMode ? (
          <Button
            variant="outline"
            className="min-h-11"
            disabled={!hasContent}
            onClick={toggleFull}
          >
            {full ? <Type data-icon="inline-start" /> : <Scan data-icon="inline-start" />}
            {full ? "按屏阅读" : "整页预览"}
          </Button>
        ) : (
          <IconButton id="paper-focus-mode" label={focusName} onClick={toggleFocus}>
            {focusMode ? <Minimize2 /> : <Maximize2 />}
          </IconButton>
        )}
      </div>
      {example && (
        <div className="mx-auto flex min-h-9 w-full max-w-[210mm] shrink-0 items-center gap-2 px-1 text-xs">
          {!compact && <Badge variant="secondary">{sample ? "版式示例" : "空白稿"}</Badge>}
          <span className="text-muted-foreground" role="status">
            {sample
              ? focusMode
                ? "示例不会写入简历"
                : "点击示例开始填写，示例不会写入简历"
              : "填写后在这里实时预览"}
          </span>
          {!compact && (
            <Button variant="ghost" size="sm" className="ml-auto" onClick={onToggleExample}>
              {sample ? "查看空白稿" : "查看版式示例"}
            </Button>
          )}
        </div>
      )}
      {!compact && pageTools}
      <PaperViewport
        key={sample ? "sample" : "draft"}
        ref={viewport}
        aria-label={sample ? "版式示例纸面" : "简历纸面"}
        className={cn(
          !compact && !focusMode && [paperSurface, "bg-muted mt-2 p-3"],
          editing &&
            "[&_[data-field]:hover]:bg-current/10 [&_[data-resume-portrait]:hover]:opacity-75",
          compact && !example && "mt-2",
          sideTools &&
            "min-[540px]:landscape:col-start-2 min-[540px]:landscape:row-span-3 min-[540px]:landscape:row-start-1 min-[540px]:landscape:mt-0 min-[540px]:landscape:pt-0"
        )}
      >
        <PaperFrame
          className="mx-auto"
          style={{ width: width + "%", maxWidth: paperMode ? `${(width / 100) * 210}mm` : "38rem" }}
        >
          <PaperPreview
            fullPage={paperMode}
            content={sample ?? content}
            templateId={templateId}
            selection={selection}
            focusItem={
              selection && (!paperMode || !position[0])
                ? JSON.stringify([selection.sectionId, selection.itemId])
                : undefined
            }
            onPageMetricsChange={setMetrics}
            interactive={!focusMode}
            linkProfiles={false}
            onLocateSection={(sectionId, itemId, field) =>
              (editing ? onCorrect : locate)({
                sectionId,
                itemId: sample ? undefined : itemId,
                field,
              })
            }
          />
        </PaperFrame>
      </PaperViewport>
      {compact && pageTools}
      {footer}
    </PreviewPanel>
  );
}
