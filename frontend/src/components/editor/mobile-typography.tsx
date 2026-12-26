"use client";

import { useState } from "react";
import { LayoutTemplate, Minimize2, RotateCcw, Scan } from "lucide-react";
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
  onPreview,
  onTrial,
  onReset,
  onUpdate,
}: {
  doc: LocalResumeDocument;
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
        <h2 className="text-lg font-semibold">排版</h2>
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
        className="bg-muted flex shrink-0 items-center justify-center gap-3 rounded-xl p-3"
      >
        {hasContent && (
          <div className="relative aspect-[210/297] w-[clamp(7.5rem,24dvh,15rem)] min-w-0 overflow-clip rounded-sm shadow-sm">
            <div inert className="absolute inset-0">
              <PaperPreview
                templateId={doc.template_id}
                content={doc.content}
                linkProfiles={false}
                onPageMetricsChange={setMetrics}
              />
            </div>
            <Button
              variant="link"
              tabIndex={-1}
              className="absolute inset-0 size-full cursor-zoom-in"
              aria-label="打开整页预览"
              onClick={onPreview}
            />
          </div>
        )}
        <div className="flex shrink-0 flex-col items-start gap-2">
          <div>
            <h3 className="text-sm font-medium">{getTemplatePreset(doc.template_id).name}</h3>
            <p className="text-foreground/75 text-xs" role="status">
              {hasContent
                ? `A4 · ${metrics?.estimated ? "预计" : ""}${metrics?.pageCount ?? "…"} 页`
                : "填写后可预览"}
            </p>
          </div>
          {hasContent && (
            <Button variant="outline" className="min-h-11" onClick={onPreview}>
              <Scan data-icon="inline-start" />
              放大预览
            </Button>
          )}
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
