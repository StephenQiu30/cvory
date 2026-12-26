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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty";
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
  footer,
}: CanvasProps) {
  const [metrics, setMetrics] = useState<PaperPageMetrics>();
  const pages = metrics?.pageCount ?? 1;
  const [zoom, setZoom] = useState(100);
  const container = useRef<HTMLDivElement>(null);
  const paperMode = !compact || full || focusMode;
  const hasContent = hasVisibleResumeContent(content);
  const width = paperMode ? zoom : 100;
  const focusName = focusMode ? "退出专注预览" : "专注预览";
  const railName = rail ? "收起章节栏" : "展开章节栏";
  return (
    <section
      className={cn(
        "bg-muted flex min-h-0 min-w-0 flex-1 flex-col",
        !compact && !focusMode && "rounded-t-2xl"
      )}
      aria-label="实时纸面预览"
    >
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-1 px-2 py-2 sm:px-3">
        {focusMode ? (
          <h2 className="text-sm font-medium">专注预览</h2>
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
          {hasContent ? (
            <div className="rounded-sm shadow-sm">
              <PaperPreview
                fullPage={paperMode}
                content={content}
                templateId={templateId}
                selection={focusMode ? undefined : selection}
                focusItem={JSON.stringify([selection.sectionId, selection.itemId])}
                onPageMetricsChange={setMetrics}
                interactive={!focusMode}
                linkProfiles={false}
                onLocateSection={(sectionId, itemId, field) => locate({ sectionId, itemId, field })}
              />
            </div>
          ) : (
            <div className="flex aspect-[210/297] flex-col items-center rounded-sm bg-white pt-[min(15dvh,9rem)] text-black [color-scheme:light] shadow-sm">
              <Empty className="flex-none">
                <EmptyHeader>
                  <EmptyTitle>{adding ? "填写后在这里预览" : "从一段经历开始"}</EmptyTitle>
                  <EmptyDescription>
                    {adding ? "确认添加后才会保存。" : "可以先写姓名，也可以直接写工作或教育经历。"}
                  </EmptyDescription>
                </EmptyHeader>
                {!focusMode && !adding && (
                  <EmptyContent className="flex-row flex-wrap justify-center">
                    <Button
                      variant="outline"
                      onClick={() => locate({ sectionId: "basics", field: "full_name" })}
                    >
                      填写姓名
                    </Button>
                    {content.sections
                      .filter((s) => s.visible && (s.type === "work" || s.type === "education"))
                      .map((s) => (
                        <Button
                          variant="outline"
                          key={s.id}
                          onClick={() => locate({ sectionId: s.id })}
                        >
                          {s.title}
                        </Button>
                      ))}
                  </EmptyContent>
                )}
              </Empty>
            </div>
          )}
        </div>
      </div>
      {paperMode && (
        <div className="text-foreground/75 flex min-h-11 shrink-0 items-center justify-between gap-2 px-3 text-xs">
          <span>
            A4 · {hasContent && metrics?.estimated ? "预计" : ""}
            {hasContent ? pages : 1} 页
          </span>
          {hasContent && pages > 1 && !compact && !adding && !focusMode ? (
            <Button size="sm" variant="ghost" onClick={onFit}>
              <Minimize2 data-icon="inline-start" />
              试试排成一页
            </Button>
          ) : (
            <span className="hidden xl:inline">
              {focusMode
                ? "按 Esc 退出专注预览"
                : adding
                  ? "试填内容还没有保存"
                  : "点击纸面可定位到对应字段"}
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
