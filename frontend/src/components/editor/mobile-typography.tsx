"use client";

import { useState } from "react";
import { LayoutTemplate, Minimize2, RotateCcw, Scan } from "lucide-react";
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
import type { PaperPageMetrics } from "@/lib/templates/smart-one-page";
import { TypographyControls, type UpdateStyle } from "./typography-controls";

export function MobileTypography({
  doc,
  example,
  onPreview,
  onTrial,
  onReset,
  onUpdate,
}: {
  doc: LocalResumeDocument;
  example?: LocalResumeDocument["content"];
  onPreview: () => void;
  onTrial: (fit?: boolean) => void;
  onReset: () => void;
  onUpdate: UpdateStyle;
}) {
  const [metrics, setMetrics] = useState<PaperPageMetrics>();
  const hasContent = hasVisibleResumeContent(doc.content);
  const overrides = doc.content.style_overrides;
  const multiple = hasContent && metrics && metrics.pageCount > 1;
  return (
    <section className="mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col gap-4 overflow-y-auto px-5 pt-2 pb-5">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <SectionHeading>排版</SectionHeading>
        <Button
          variant="ghost"
          disabled={!hasStyleOverrides(overrides)}
          className="min-h-11"
          onClick={onReset}
        >
          <RotateCcw data-icon="inline-start" />
          恢复默认排版
        </Button>
      </div>
      <section
        aria-label="排版预览"
        className="flex shrink-0 items-center justify-center gap-4 py-1"
      >
        <PaperFrame className="relative aspect-[210/297] w-[clamp(7.5rem,24dvh,15rem)] min-w-0 overflow-clip rounded-sm">
          <div inert className="absolute inset-0">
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
            <h3 className="text-sm font-medium">{getTemplatePreset(doc.template_id).name}</h3>
            <p className="text-foreground/75 text-xs" role="status">
              {hasContent
                ? `A4 · ${metrics?.estimated ? "预计" : ""}${metrics?.pageCount ?? "…"} 页`
                : example
                  ? "版式示例 · 未写入"
                  : "A4 · 空白简历"}
            </p>
          </div>

          <Button variant="outline" className="min-h-11" onClick={onPreview}>
            <Scan data-icon="inline-start" />
            放大预览
          </Button>
          <Button variant="outline" className="min-h-11" onClick={() => onTrial()}>
            <LayoutTemplate data-icon="inline-start" />
            试换模板
          </Button>
        </div>
      </section>
      {multiple && (
        <div className="flex shrink-0 items-center justify-between gap-2">
          <span className="text-muted-foreground min-w-0 truncate text-sm">
            {metrics.nextSection ? `第 2 页从「${metrics.nextSection}」开始` : "内容超过一页"}
          </span>
          <Button variant="outline" className="min-h-11" onClick={() => onTrial(true)}>
            <Minimize2 data-icon="inline-start" />
            试试排成一页
          </Button>
        </div>
      )}
      <TypographyControls
        style={resolveEffectiveStyle(doc.template_id, overrides)}
        overrides={overrides}
        onUpdate={onUpdate}
      />
    </section>
  );
}
