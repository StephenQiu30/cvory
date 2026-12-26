"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  Maximize2,
  Minimize2,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Scan,
  Type,
} from "lucide-react";
import { SectionHeading } from "@/components/layout/headings";
import { PaperFrame } from "@/components/preview/paper-frame";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { PaperPreview } from "@/components/preview/paper-preview";
import {
  hasVisibleResumeContent,
  type ResumeContent,
  type SupportedTemplateId,
} from "@/lib/contract/contract";
import { hasStyleOverrides, resolveEffectiveStyle } from "@/lib/templates/presets";
import type { PaperPageMetrics } from "@/lib/templates/smart-one-page";
import { type Selection } from "@/lib/storage/authoring";
import { cn } from "@/lib/utils";
import { TypographyControls, type UpdateStyle } from "./typography-controls";

interface CanvasProps {
  templateId: SupportedTemplateId;
  content: ResumeContent;
  selection: Selection;
  locate: (target: Selection) => void;
  compact: boolean;
  rail: boolean;
  toggleRail: () => void;
  focusMode: boolean;
  toggleFocus: () => void;
  adding: boolean;
  onUpdate: UpdateStyle;
  onReset: () => void;
  onFit: () => void;
  full: boolean;
  toggleFull: () => void;
  showHints: boolean;
  onShowHintsChange: (next: boolean) => void;
  footer?: ReactNode;
}
export function PaperCanvas({
  templateId,
  content,
  selection,
  locate,
  compact,
  rail,
  toggleRail,
  focusMode,
  toggleFocus,
  adding,
  onUpdate,
  onReset,
  onFit,
  full,
  toggleFull,
  showHints,
  onShowHintsChange,
  footer,
}: CanvasProps) {
  const [metrics, setMetrics] = useState<PaperPageMetrics>();
  const pages = metrics?.pageCount ?? 1;
  const [zoom, setZoom] = useState(100);
  const container = useRef<HTMLDivElement>(null);
  const paperMode = !compact || full || focusMode;
  const hasContent = hasVisibleResumeContent(content);
  const hints = !hasContent || (!focusMode && showHints);
  const placeholderSwitch = hasContent && !focusMode && (
    <Label className="shrink-0">
      <Switch size="sm" checked={showHints} onCheckedChange={onShowHintsChange} />
      显示占位
    </Label>
  );
  const width = paperMode ? zoom : 100;
  const focusName = focusMode ? "退出专注预览" : "专注预览";
  const railName = rail ? "收起章节栏" : "展开章节栏";
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="实时纸面预览">
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-1 px-2 py-2 sm:px-3">
        {focusMode ? (
          <SectionHeading size="compact">专注预览</SectionHeading>
        ) : compact ? (
          <span className="text-foreground/75 pl-1 text-xs">
            {adding ? "试填预览" : "点正文即可修改"}
          </span>
        ) : (
          <Button
            size="icon"
            variant="ghost"
            aria-label={railName}
            title={railName}
            aria-expanded={rail}
            onClick={toggleRail}
          >
            {rail ? <PanelLeftClose /> : <PanelLeftOpen />}
          </Button>
        )}
        {adding ? (
          <Badge variant="outline">尚未添加</Badge>
        ) : (
          !compact &&
          !focusMode && (
            <div className="flex min-w-0 flex-wrap items-center justify-center">
              <TypographyControls
                compact
                style={resolveEffectiveStyle(templateId, content.style_overrides)}
                overrides={content.style_overrides}
                onUpdate={onUpdate}
              />
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="恢复默认排版"
                title="恢复默认排版"
                onClick={onReset}
                disabled={!hasStyleOverrides(content.style_overrides)}
              >
                <RotateCcw />
              </Button>
            </div>
          )
        )}
        {compact && !adding && placeholderSwitch}
        {compact && !focusMode ? (
          <Button variant="outline" onClick={toggleFull}>
            {full ? <Type data-icon="inline-start" /> : <Scan data-icon="inline-start" />}
            {full ? "按屏阅读" : "整页预览"}
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            id="paper-focus-mode"
            aria-label={focusName}
            title={focusName}
            onClick={toggleFocus}
          >
            {focusMode ? <Minimize2 /> : <Maximize2 />}
          </Button>
        )}
      </div>
      <div
        ref={container}
        tabIndex={0}
        role="region"
        aria-label="简历纸面"
        className={cn(
          "min-h-0 flex-1 overflow-auto overscroll-contain px-3 pt-1 pb-5",
          !compact && "px-5 lg:px-8"
        )}
      >
        <div
          className="mx-auto"
          style={{ width: width + "%", maxWidth: paperMode ? `${(width / 100) * 210}mm` : "38rem" }}
        >
          <PaperFrame className="rounded-sm">
            <PaperPreview
              fullPage={paperMode}
              showPlaceholders={hints}
              content={content}
              templateId={templateId}
              selection={focusMode ? undefined : selection}
              focusItem={JSON.stringify([selection.sectionId, selection.itemId])}
              onPageMetricsChange={setMetrics}
              interactive={!focusMode}
              linkProfiles={false}
              onLocateSection={(sectionId, itemId, field) => locate({ sectionId, itemId, field })}
            />
          </PaperFrame>
        </div>
      </div>
      {paperMode && (
        <div className="text-foreground/75 flex min-h-11 shrink-0 items-center justify-between gap-2 px-3 text-xs">
          <span>
            {hasContent ? (
              <>
                {adding ? "试填 " : hints ? "成品 " : ""}A4 · {metrics?.estimated ? "预计" : ""}
                {pages} 页
              </>
            ) : (
              "A4 · 空白简历"
            )}
          </span>
          {!compact && placeholderSwitch}
          {hasContent && pages > 1 && !compact && !adding && !focusMode ? (
            <Button size="sm" variant="ghost" onClick={onFit}>
              <Minimize2 data-icon="inline-start" />
              试试排成一页
            </Button>
          ) : (
            <span className="hidden 2xl:inline">
              {focusMode
                ? "按 Esc 退出专注预览"
                : adding
                  ? "试填内容还没有保存"
                  : hints
                    ? "点击纸面填写，灰字不会导出"
                    : "点击纸面填写"}
            </span>
          )}
          <div className="flex items-center">
            <Button
              size="icon"
              variant="ghost"
              disabled={zoom <= 60}
              aria-label="缩小"
              title="缩小"
              onClick={() => setZoom(zoom - 10)}
            >
              <Minus />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              title="适应宽度"
              aria-label={`${zoom}%，适应宽度`}
              onClick={() => setZoom(100)}
            >
              {zoom}%
            </Button>
            <Button
              size="icon"
              variant="ghost"
              disabled={zoom >= 160}
              aria-label="放大"
              title="放大"
              onClick={() => setZoom(zoom + 10)}
            >
              <Plus />
            </Button>
          </div>
        </div>
      )}
      {footer}
    </section>
  );
}
