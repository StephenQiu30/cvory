"use client";

import { Heading, Text } from "@/components/ui/typeset";
import { LayoutTemplate, Minimize2, RotateCcw, Scan } from "lucide-react";
import { paperSurface } from "@/components/layout/writing-surface";
import { cn } from "@/lib/utils";
import { SectionHeading } from "@/components/layout/headings";
import { PaperFrame, PreviewButton } from "@/components/preview/paper-frame";
import { PaperPreview } from "@/components/preview/paper-preview";
import { Button } from "@/components/ui/button";
import { hasVisibleResumeContent, type LocalResumeDocument } from "@/lib/contract/contract";
import {
  getTemplatePreset,
  hasStyleOverrides,
  resolveEffectiveStyle,
} from "@/lib/templates/presets";
import {
  PaperNavigation,
  usePaperPages,
  type PagePosition,
} from "@/components/preview/paper-navigation";
import { TypographyControls, type UpdateStyle } from "./typography-controls";

export function MobileTypography({
  position,
  doc,
  example,
  onPreview,
  onTrial,
  onReset,
  onUpdate,
  onScheme,
}: {
  position: PagePosition;
  doc: LocalResumeDocument;
  example?: LocalResumeDocument["content"];
  onPreview: () => void;
  onTrial: (fit?: boolean) => void;
  onReset: () => void;
  onUpdate: UpdateStyle;
  onScheme: (style: LocalResumeDocument["content"]["style_overrides"]) => void;
}) {
  const hasContent = hasVisibleResumeContent(doc.content);
  const { viewport, metrics, setMetrics, navigation } = usePaperPages(hasContent, position);
  const overrides = doc.content.style_overrides;
  const multiple = hasContent && metrics && metrics.pageCount > 1;
  return (
    <section className="mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-5 min-[600px]:landscape:max-w-none min-[600px]:landscape:flex-row min-[600px]:landscape:items-start min-[600px]:landscape:gap-6">
      <div className="flex min-w-0 shrink-0 flex-col gap-4 min-[600px]:landscape:w-1/2 min-[600px]:landscape:gap-2">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <SectionHeading>排版</SectionHeading>
          <Button
            variant="ghost"
            disabled={!hasStyleOverrides(overrides)}
            className="mobile-control"
            onClick={onReset}
          >
            <RotateCcw data-icon="inline-start" />
            恢复默认排版
          </Button>
        </div>
        <section
          aria-label="排版预览"
          className={cn(paperSurface, "flex shrink-0 items-center justify-center gap-3 p-3")}
        >
          <PaperFrame className="relative aspect-[210/297] w-[clamp(7.5rem,24dvh,15rem)] min-w-0">
            <div inert ref={viewport} className="absolute inset-0 overflow-hidden">
              <PaperPreview
                templateId={doc.template_id}
                content={example ?? doc.content}
                linkProfiles={false}
                onPageMetricsChange={setMetrics}
              />
            </div>
            <PreviewButton label="打开整页预览" onPreview={onPreview} tabIndex={-1} />
          </PaperFrame>
          <div className="flex shrink-0 flex-col items-start gap-2">
            <div>
              <Heading as="h3" className="text-sm font-medium">
                {getTemplatePreset(doc.template_id).name}
              </Heading>
              {hasContent ? (
                <PaperNavigation {...navigation} />
              ) : (
                <Text muted size="xs" role="status">
                  {example ? "版式示例 · 未写入" : "A4 · 空白简历"}
                </Text>
              )}
            </div>

            <Button variant="outline" className="mobile-control" onClick={onPreview}>
              <Scan data-icon="inline-start" />
              放大预览
            </Button>
            <Button variant="outline" className="mobile-control" onClick={() => onTrial()}>
              <LayoutTemplate data-icon="inline-start" />
              试换模板
            </Button>
          </div>
        </section>
        {multiple && (
          <div className="flex shrink-0 items-center justify-between gap-2">
            <Text as="span" muted size="sm" className="min-w-0 wrap-anywhere">
              {metrics.nextSection ? `第 2 页 · ${metrics.nextSection}` : "内容超过一页"}
            </Text>
            <Button variant="outline" className="mobile-control" onClick={() => onTrial(true)}>
              <Minimize2 data-icon="inline-start" />
              试试排成一页
            </Button>
          </div>
        )}
      </div>
      <TypographyControls
        style={resolveEffectiveStyle(doc.template_id, overrides)}
        overrides={overrides}
        onScheme={onScheme}
        onUpdate={onUpdate}
      />
    </section>
  );
}
