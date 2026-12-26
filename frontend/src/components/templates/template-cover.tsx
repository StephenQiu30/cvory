import { useState, type ComponentProps } from "react";
import { PaperCover } from "@/components/preview/paper-frame";
import { PaperPreview } from "@/components/preview/paper-preview";
import type { ResumeTemplatePreset } from "@/lib/templates/presets";
import { samples, type Example } from "@/lib/templates/samples";
import { TemplateSample } from "./template-sample";

export function TemplateCover({
  preset,
  example = "career",
  compact = false,
  ...link
}: Pick<ComponentProps<typeof PaperCover>, "href" | "onNavigate"> & {
  preset: ResumeTemplatePreset;
  example?: Example;
  compact?: boolean;
}) {
  const [pages, setPages] = useState(1);
  return (
    <PaperCover
      {...link}
      label={`放大${preset.name}纸样`}
      size={compact ? "template" : "page"}
      tabIndex={compact ? -1 : undefined}
      badge={pages > 1 && `${pages} 页`}
    >
      <PaperPreview
        templateId={preset.id}
        content={samples[example]}
        linkProfiles={false}
        onPageMetricsChange={(metrics) => setPages(metrics.pageCount)}
        placeholder={<TemplateSample preset={preset} example={example} />}
      />
    </PaperCover>
  );
}
