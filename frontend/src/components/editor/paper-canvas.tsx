"use client";
import { Text } from "@/components/ui/typeset";
import { PaperActions, paperTarget, type PaperCommands, type PaperTarget } from "./paper-actions";
import { ButtonGroup } from "@/components/ui/button-group";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";

import { IconButton } from "@/components/shared/icon-button";
import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  LayoutTemplate,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Scan,
  SlidersHorizontal,
  PencilLine,
  Type,
  X,
} from "lucide-react";
import { writingCanvas } from "@/components/layout/writing-surface";
import { SectionHeading } from "@/components/layout/headings";
import { PaperFrame, PaperViewport } from "@/components/preview/paper-frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PaperPreview } from "@/components/preview/paper-preview";
import type { PaperHit } from "@/components/preview/resume-paper";
import {
  hasVisibleResumeContent,
  type ResumeContent,
  type SupportedTemplateId,
} from "@/lib/contract/contract";
import {
  PaperNavigation,
  usePaperPages,
  type PagePosition,
} from "@/components/preview/paper-navigation";
import { nextPaperAction, type PreviewSelection, type Selection } from "@/lib/storage/authoring";
import { cn } from "@/lib/utils";

// Keep the editor out of the printed flow. A long paragraph can span several
// pages, and clearing a field can temporarily remove its node altogether.
function paperAnchor({ element, lineOffset }: PaperHit, field: string) {
  let last = element.getBoundingClientRect();
  const trigger = element.closest<HTMLElement>('[role="button"]');
  return {
    field,
    trigger,
    current: {
      contextElement: element,
      getBoundingClientRect() {
        if (element.isConnected) last = element.getBoundingClientRect();
        if (last.height <= 40) return last;
        const offset = Math.min(last.height - 20, Math.max(0, lineOffset - 10));
        return new DOMRect(last.x, last.y + offset, last.width, 20);
      },
    },
  };
}

interface CanvasProps {
  position: PagePosition;
  templateId: SupportedTemplateId;
  content: ResumeContent;
  example?: ResumeContent;
  showExample: boolean;
  onToggleExample: () => void;
  selection?: PreviewSelection;
  locate: (target: Selection) => void;
  quickStyle: ReactNode;
  onTemplate: () => void;
  commands: PaperCommands;
  correction: ReactNode;
  onCorrect: (target: Selection) => void;
  compact: boolean;
  focusMode: boolean;
  toggleFocus: () => void;
  adding: boolean;
  showStyle: boolean;
  toggleStyle: () => void;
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
  quickStyle,
  onTemplate,
  commands,
  correction,
  onCorrect,
  compact,
  focusMode,
  toggleFocus,
  adding,
  showStyle,
  toggleStyle,
  onFit,
  full,
  toggleFull,
  footer,
}: CanvasProps) {
  const [tools, setTools] = useState<PaperTarget>();
  const [zoom, setZoom] = useState(100);
  const hasContent = !!selection || hasVisibleResumeContent(content);
  const [correcting, setCorrecting] = useState(false);
  const [anchor, setAnchor] = useState<ReturnType<typeof paperAnchor>>();
  // Clearing the last field must not swap in example text while typing.
  const editing = (correcting || !!anchor) && !!correction && !focusMode && !showStyle;
  function toggleCorrection() {
    setAnchor(undefined);
    setTools(undefined);
    setCorrecting(!editing);
  }
  function closeCorrection() {
    setAnchor(undefined);
    anchor?.trigger?.focus({ preventScroll: true });
  }
  const example = editing ? undefined : emptyExample;
  const sample = showExample ? example : undefined;
  const canCorrect = editing || (!!correction && !example && !focusMode && hasContent);
  const adjustable = canCorrect && !editing && !showStyle && !adding && !focusMode && !sample;
  const action = hasContent && !adding && !focusMode ? nextPaperAction(content) : undefined;
  const suggestion = action && (
    <Button
      variant="ghost"
      size="sm"
      className="mobile-control min-w-0 shrink"
      onClick={() => locate(action.target)}
    >
      <Text as="span" className="truncate">
        {action.label}
      </Text>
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
  const standard = !compact && !focusMode;
  const zoomTools = (
    <ButtonGroup aria-label="预览缩放">
      <IconButton
        size={standard ? "icon-sm" : "icon"}
        disabled={zoom <= 60}
        label="缩小"
        onClick={() => setZoom(zoom - 10)}
      >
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
      <IconButton
        size={standard ? "icon-sm" : "icon"}
        disabled={zoom >= 160}
        label="放大"
        onClick={() => setZoom(zoom + 10)}
      >
        <Plus />
      </IconButton>
    </ButtonGroup>
  );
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
        <Text as="span">{focusMode && sample ? "A4 · 版式示例" : "A4"}</Text>
      )}
      {zoomTools}
    </div>
  );

  return (
    <section
      role="region"
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col",
        compact || focusMode ? writingCanvas : "bg-background overflow-hidden rounded-xl",
        compact || focusMode ? "px-3 pt-2" : "@container/sheet",
        sideTools &&
          "min-[540px]:landscape:grid min-[540px]:landscape:grid-cols-[10rem_minmax(0,1fr)] min-[540px]:landscape:grid-rows-[auto_minmax(0,1fr)]"
      )}
      aria-label="实时纸面预览"
    >
      {standard && !showStyle && (
        <div className="hidden shrink-0 px-4 pt-3 @min-[28rem]/sheet:block">{quickStyle}</div>
      )}
      {standard && (
        <div className="text-muted-foreground flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-1 px-2 @min-[29rem]/sheet:px-4">
          <div className="flex min-w-0 items-center gap-2">
            {example ? (
              <Badge variant="secondary" role="status">
                {sample ? "版式示例" : "空白稿"}
              </Badge>
            ) : hasContent ? (
              <PaperNavigation {...navigation} />
            ) : (
              <Text as="span" muted size="xs">
                A4
              </Text>
            )}
          </div>
          <div className="flex items-center gap-1">
            {zoomTools}
            <Button
              size="sm"
              variant="ghost"
              onClick={onTemplate}
              aria-label="试换模板"
              title="试换模板"
            >
              <LayoutTemplate />
              <Text as="span" className="hidden @min-[32rem]/sheet:inline">
                模板
              </Text>
            </Button>
            {example && (
              <Button variant="ghost" size="sm" onClick={onToggleExample}>
                {sample ? "查看空白稿" : "查看版式示例"}
              </Button>
            )}
            {canCorrect && !showStyle && (
              <Button
                variant={editing ? "secondary" : "ghost"}
                size="sm"
                aria-label="纸面编辑"
                data-paper-toggle=""
                title="纸面编辑"
                aria-pressed={editing}
                onClick={toggleCorrection}
              >
                <PencilLine data-icon="inline-start" />
                <Text as="span" className="hidden @min-[32rem]/sheet:inline">
                  {editing ? "完成" : "纸面编辑"}
                </Text>
              </Button>
            )}
            <Button
              id="style-trigger"
              aria-pressed={showStyle}
              aria-controls={showStyle ? "style-panel" : undefined}
              size="sm"
              variant={showStyle ? "secondary" : "ghost"}
              onClick={() => {
                setCorrecting(false);
                setAnchor(undefined);
                toggleStyle();
              }}
            >
              <SlidersHorizontal data-icon="inline-start" />
              {showStyle ? "返回填写" : "排版"}
            </Button>
            <IconButton
              size="icon-sm"
              id="paper-focus-mode"
              label={focusName}
              onClick={toggleFocus}
            >
              <Maximize2 />
            </IconButton>
          </div>
        </div>
      )}
      {standard && hasContent && !adding && (pages > 1 || suggestion) && (
        <div className="flex items-center justify-end px-4 pb-2">
          {pages > 1 ? (
            <Button size="sm" variant="outline" onClick={onFit}>
              试试排成一页
            </Button>
          ) : (
            suggestion
          )}
        </div>
      )}
      {editing && anchor && (
        <Popover open onOpenChange={(open) => !open && setAnchor(undefined)}>
          <PopoverAnchor virtualRef={anchor} />
          <PopoverContent
            align="start"
            side="top"
            collisionPadding={{
              top: compact ? 64 : 72,
              bottom: compact ? 64 : 12,
              left: 12,
              right: 12,
            }}
            aria-label="纸面编辑"
            className={cn(
              "max-h-[min(26rem,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain",
              anchor.field === "body" && "w-[28rem]"
            )}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.nativeEvent.isComposing &&
                e.target instanceof HTMLInputElement
              ) {
                e.preventDefault();
                closeCorrection();
              }
            }}
            onEscapeKeyDown={(e) => {
              e.preventDefault();
              if (!e.isComposing) closeCorrection();
            }}
            onInteractOutside={(e) => {
              if (
                e.target instanceof Element &&
                e.target.closest(
                  '#editor-fields :is(input, textarea, [contenteditable=true]), [data-editor-history], [data-paper-toggle], .resume-paper [role="button"]'
                )
              )
                e.preventDefault();
            }}
          >
            <div id="paper-correction" role="region" aria-label="纸面修改" className="relative">
              <IconButton
                label="关闭纸面修改"
                size="icon-sm"
                className="absolute top-0 right-0"
                onClick={closeCorrection}
              >
                <X />
              </IconButton>
              {correction}
            </div>
          </PopoverContent>
        </Popover>
      )}
      {!standard && (
        <div
          className={cn(
            "@container/paper-tools mx-auto flex min-h-10 w-full max-w-[210mm] shrink-0 items-center justify-between gap-1 py-1",
            sideTools && "min-[540px]:landscape:flex-col"
          )}
        >
          {focusMode ? (
            <SectionHeading size="compact">专注预览</SectionHeading>
          ) : compact && example ? (
            <Text as="span" size="sm" medium>
              {sample ? "版式示例" : "我的简历"}
            </Text>
          ) : canCorrect ? (
            <Button
              variant={editing ? "secondary" : "ghost"}
              className="mobile-control"
              data-paper-toggle=""
              aria-pressed={editing}
              onClick={toggleCorrection}
            >
              <PencilLine data-icon="inline-start" />
              {editing ? "完成编辑" : "纸面编辑"}
            </Button>
          ) : (
            <Text as="span" muted size="xs" className="pl-1">
              {hasContent ? "预览" : "空白简历"}
            </Text>
          )}
          {compact && !focusMode && !example && suggestion}
          {compact && example && !focusMode ? (
            <Button variant="outline" className="mobile-control" onClick={onToggleExample}>
              {sample ? "查看空白稿" : "查看版式示例"}
            </Button>
          ) : compact && !focusMode ? (
            <Button
              variant="outline"
              className="mobile-control"
              disabled={!hasContent}
              onClick={toggleFull}
            >
              {full ? <Type data-icon="inline-start" /> : <Scan data-icon="inline-start" />}
              {full ? "按屏阅读" : "整页预览"}
            </Button>
          ) : (
            <IconButton id="paper-focus-mode" label={focusName} onClick={toggleFocus}>
              <Minimize2 />
            </IconButton>
          )}
        </div>
      )}
      {!compact && focusMode && pageTools}
      <PaperViewport
        key={sample ? "sample" : "draft"}
        ref={viewport}
        onScroll={() => setTools(undefined)}
        onPointerDown={(e) => {
          if (e.target instanceof Element && !e.target.closest("[data-paper-actions]"))
            setTools(undefined);
        }}
        onPointerLeave={(e) => {
          if (
            e.pointerType === "mouse" &&
            !e.currentTarget.querySelector("[data-paper-actions]:focus-within")
          )
            setTools(undefined);
        }}
        onPointerOver={(e) => {
          if (
            !adjustable ||
            compact ||
            e.pointerType !== "mouse" ||
            !(e.target instanceof Element) ||
            e.target.closest("[data-paper-actions]")
          )
            return;
          const next = paperTarget(e.target, e.currentTarget);
          setTools((old) => (old?.element === next?.element ? old : next));
        }}
        onKeyDownCapture={(e) => {
          if (!adjustable || e.key !== "F2" || !(e.target instanceof Element)) return;
          const target = paperTarget(
            e.shiftKey
              ? (e.target.closest("section")?.querySelector(".paper-heading") ?? e.target)
              : e.target,
            e.currentTarget
          );
          if (!target) return;
          e.preventDefault();
          setTools(target);
          requestAnimationFrame(() =>
            viewport.current?.querySelector<HTMLElement>("[data-paper-actions] button")?.focus()
          );
        }}
        aria-label={sample ? "版式示例纸面" : "简历纸面"}
        className={cn(
          "relative",
          standard && "px-4 pt-1 pb-6 @min-[29rem]/sheet:px-6",
          editing &&
            "[&_[data-field]:hover]:bg-current/10 [&_[data-resume-portrait]:hover]:opacity-75",
          compact && !example && "mt-2",
          sideTools &&
            "min-[540px]:landscape:col-start-2 min-[540px]:landscape:row-span-2 min-[540px]:landscape:row-start-1 min-[540px]:landscape:mt-0 min-[540px]:landscape:pt-0"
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
              !anchor && selection && (!paperMode || !position[0])
                ? JSON.stringify([selection.sectionId, selection.itemId])
                : undefined
            }
            onPageMetricsChange={setMetrics}
            interactive={!focusMode}
            linkProfiles={false}
            onLocateSection={(sectionId, itemId, field, hit) => {
              const target = { sectionId, itemId: sample ? undefined : itemId, field };
              if (
                adjustable &&
                compact &&
                !hit.direct &&
                viewport.current &&
                sectionId !== "basics" &&
                field !== "start_month" &&
                field !== "end_month"
              ) {
                setTools(paperTarget(hit.element, viewport.current, field));
                return;
              }
              setTools(undefined);
              if (!editing && !(hit.direct && canCorrect && !showStyle)) return locate(target);
              setAnchor(paperAnchor(hit, field));
              onCorrect(target);
            }}
          />
        </PaperFrame>
        {adjustable && tools && (
          <PaperActions
            commands={commands}
            target={tools}
            close={() => setTools(undefined)}
            edit={() => {
              const { element, sectionId, itemId } = tools;
              const field = tools.field
                ? tools.hit
                : (element.querySelector<HTMLElement>("[data-field]") ?? element);
              const name = tools.field ?? field.dataset.field ?? "body";
              setTools(undefined);
              setAnchor(paperAnchor({ element: field, direct: true, lineOffset: 0 }, name));
              onCorrect({ sectionId, itemId, field: name });
            }}
          />
        )}
      </PaperViewport>
      {compact && pageTools}
      {footer}
    </section>
  );
}
