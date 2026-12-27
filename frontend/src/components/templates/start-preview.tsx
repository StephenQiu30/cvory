"use client";

import { memo, useState } from "react";
import { Expand } from "lucide-react";
import { PaperFrame } from "@/components/preview/paper-frame";
import { PaperPreview } from "@/components/preview/paper-preview";
import { PaperViewer } from "@/components/preview/paper-viewer";
import { Button } from "@/components/ui/button";
import type { SupportedTemplateId } from "@/lib/contract/contract";
import type { ImportCandidate } from "@/lib/storage/read-import";
import { getTemplatePreset } from "@/lib/templates/presets";
import { samples, type Example } from "@/lib/templates/samples";
import type { PaperPageMetrics } from "@/lib/templates/smart-one-page";
import { TemplateSample } from "./template-sample";
import { TemplateSelect } from "./template-select";
import { UseTemplateButton } from "./use-template-button";

const PaperLines = memo(function PaperLines() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 520 450"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.8"
      className="text-foreground/25 pointer-events-none absolute inset-0 size-full motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-focus-within/folio:rotate-3 motion-safe:pointer-fine:group-hover/folio:rotate-3"
    >
      {Array.from({ length: 25 }, (_, i) => (
        <rect
          key={i}
          x="98"
          y="42"
          width="324"
          height="366"
          rx={10 + i}
          transform={"rotate(" + (i - 12) * 3.45 + " 260 225)"}
        />
      ))}
    </svg>
  );
});

export function StartPreview({
  source,
  starter,
  templateId,
  onTemplateChange,
}: {
  source: ImportCandidate | null | undefined;
  starter: Example;
  templateId: SupportedTemplateId;
  onTemplateChange: (id: SupportedTemplateId) => void;
}) {
  const [metrics, setMetrics] = useState<PaperPageMetrics>();
  const sample = source === undefined;
  const content = sample ? samples[starter] : source?.review.content;
  const preset = getTemplatePreset(templateId);
  const label = sample ? "简历示例" : "简历实时预览";
  return (
    <section
      id="examples"
      aria-label={label}
      data-nosnippet
      className="flex min-w-0 flex-col items-center gap-4"
    >
      <div className="group/folio relative flex w-full justify-center">
        <PaperLines />
        <div className="group relative w-[min(68%,20rem)]">
          <PaperFrame aria-hidden inert className="aspect-[210/297] bg-white">
            {sample ? (
              <TemplateSample preset={preset} example={starter} priority />
            ) : (
              content && (
                <PaperPreview
                  templateId={templateId}
                  content={content}
                  linkProfiles={false}
                  onPageMetricsChange={setMetrics}
                />
              )
            )}
          </PaperFrame>
          {content && (
            <PaperViewer
              title={label + " · " + preset.name}
              content={content}
              templateId={templateId}
            >
              <Button
                variant="link"
                type="button"
                aria-label={"放大" + label}
                className="absolute inset-0 size-full cursor-zoom-in"
              >
                <span className="bg-background text-foreground absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-lg shadow-sm group-focus-within:opacity-100 group-hover:opacity-100 motion-safe:transition-opacity pointer-fine:opacity-0">
                  <Expand aria-hidden />
                </span>
              </Button>
            </PaperViewer>
          )}
        </div>
      </div>
      <div className="flex w-full max-w-xs flex-wrap items-center justify-between gap-1">
        <TemplateSelect
          value={templateId}
          onValueChange={onTemplateChange}
          label="新建与导入版式"
          showPosition
          className="w-fit"
        />
        {sample ? (
          <UseTemplateButton templateId={templateId} example={starter} />
        ) : (
          content &&
          metrics && (
            <span className="text-muted-foreground text-sm tabular-nums">
              A4 · {metrics.estimated ? "预计" : ""}
              {metrics.pageCount} 页
            </span>
          )
        )}
      </div>
    </section>
  );
}
