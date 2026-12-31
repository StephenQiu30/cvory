"use client";

import { Text } from "@/components/ui/typeset";
import { IconButton } from "@/components/shared/icon-button";
import { PaperFrame } from "@/components/preview/paper-frame";
import { PaperViewer } from "@/components/preview/paper-viewer";
import { samples, type Example } from "@/lib/templates/samples";
import { useState } from "react";
import { Expand, RotateCcw } from "lucide-react";
import { TypographyControls, type UpdateStyle } from "@/components/editor/typography-controls";
import { PaperPreview } from "@/components/preview/paper-preview";
import { TemplateSample, TemplateBadge } from "@/components/templates/template-sample";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import { Button } from "@/components/ui/button";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/headings";
import { FieldGroup } from "@/components/ui/field";
import type { StyleOverrides } from "@/lib/contract/contract";
import {
  FEATURED_TEMPLATE_COUNT,
  RESUME_TEMPLATE_PRESETS,
  hasStyleOverrides,
  resolveEffectiveStyle,
  type ResumeTemplatePreset,
} from "@/lib/templates/presets";

export function TemplateDetailPreview({
  preset,
  fromResumes,
  example,
}: {
  readonly preset: ResumeTemplatePreset;
  readonly fromResumes: boolean;
  readonly example: Example;
}) {
  const [overrides, setOverrides] = useState<StyleOverrides>({});
  const effectiveStyle = resolveEffectiveStyle(preset.id, overrides);
  const hasOverrides = hasStyleOverrides(overrides);
  const library = new URLSearchParams();
  if (example === "graduate") library.set("example", "graduate");
  if (RESUME_TEMPLATE_PRESETS.findIndex((t) => t.id === preset.id) >= FEATURED_TEMPLATE_COUNT) {
    library.set("templates", "all");
  }
  const returnPath = fromResumes ? "/resumes" : library.size ? `/?${library}` : "/";

  const handleUpdate: UpdateStyle = (key, value) => {
    setOverrides((prev) => ({ ...prev, [key]: value }));
  };

  const previewContent = {
    ...samples[example],
    style_overrides: overrides,
  };

  return (
    <div className="grid gap-5 md:grid-cols-[2fr_3fr] md:items-start md:gap-x-12">
      <section className="contents md:sticky md:top-20 md:flex md:flex-col md:items-start md:gap-5">
        <BackLink href={`${returnPath}#${preset.id}`}>
          {fromResumes ? "返回我的简历" : "返回模板库"}
        </BackLink>

        <PageHeader title={preset.name}>
          <TemplateBadge preset={preset} />
        </PageHeader>

        <div className="grid gap-1.5">
          <Text className="hidden md:block">{preset.tagline}。</Text>
          <Text muted size="sm">
            {preset.scenario}
          </Text>
          {preset.source && (
            <Text muted size="xs">
              移植自{" "}
              <a
                className="underline underline-offset-4"
                href={preset.source.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {preset.source.name}
              </a>{" "}
              ·{" "}
              <a
                className="underline underline-offset-4"
                href={"/licenses/" + preset.source.license + ".txt"}
                target="_blank"
                rel="noopener noreferrer"
              >
                MIT 许可
              </a>
            </Text>
          )}
        </div>

        <FieldGroup className="order-2 w-full gap-4">
          <div className="flex items-center justify-between gap-2">
            <Text as="span" size="sm" medium>
              排版设置
            </Text>
            {hasOverrides && (
              <Button type="button" variant="ghost" size="xs" onClick={() => setOverrides({})}>
                <RotateCcw data-icon="inline-start" aria-hidden="true" />
                恢复默认
              </Button>
            )}
          </div>
          <TypographyControls
            style={effectiveStyle}
            overrides={overrides}
            onScheme={setOverrides}
            onUpdate={handleUpdate}
          />
        </FieldGroup>

        <div className="bg-background sticky bottom-0 z-10 order-3 flex w-full items-center justify-between gap-2 py-3 md:static md:py-0">
          <UseTemplateButton templateId={preset.id} example={example} styleOverrides={overrides} />
          <UseTemplateButton
            templateId={preset.id}
            starter={example}
            styleOverrides={overrides}
            prominent
            label={hasOverrides ? "按此配置创建" : "用此模板"}
          />
        </div>
      </section>
      <div className="relative order-1 min-w-0">
        <PaperViewer title={preset.name} content={previewContent} templateId={preset.id}>
          <IconButton variant="secondary" className="absolute top-2 right-2 z-10" label="放大纸样">
            <Expand />
          </IconButton>
        </PaperViewer>
        <PaperFrame className="mx-auto max-w-[min(100%,36svh)] md:max-w-none" data-nosnippet>
          <PaperPreview
            templateId={preset.id}
            content={previewContent}
            linkProfiles={false}
            placeholder={<TemplateSample preset={preset} example={example} priority />}
          />
        </PaperFrame>
      </div>
    </div>
  );
}
