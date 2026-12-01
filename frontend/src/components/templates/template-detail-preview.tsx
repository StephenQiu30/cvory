"use client";

import { useState } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { TypographyControls, type UpdateStyle } from "@/components/editor/typography-controls";
import { PaperPreview } from "@/components/preview/paper-preview";
import { TemplateSample } from "@/components/templates/template-sample";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ResumeSpacingPreset, StyleOverrides } from "@/lib/contract/contract";
import {
  FICTIONAL_SAMPLE_RESUME,
  hasStyleOverrides,
  resolveEffectiveStyle,
  type ResumeTemplatePreset,
} from "@/lib/templates/presets";

export function TemplateDetailPreview({
  preset,
  fromResumes,
}: {
  readonly preset: ResumeTemplatePreset;
  readonly fromResumes: boolean;
}) {
  const [overrides, setOverrides] = useState<StyleOverrides>({});
  const effectiveStyle = resolveEffectiveStyle(preset.id, overrides);
  const hasOverrides = hasStyleOverrides(overrides);

  const handleUpdate: UpdateStyle = (key, value) => {
    setOverrides((prev) => ({ ...prev, [key]: value }));
  };

  const previewContent = {
    ...FICTIONAL_SAMPLE_RESUME.content,
    style_overrides: overrides,
  };

  return (
    <div className="grid gap-8 md:grid-cols-[2fr_3fr] md:items-start md:gap-12">
      <section className="flex flex-col items-start gap-5 md:sticky md:top-8">
        <Button asChild variant="ghost" size="sm">
          <Link href={`${fromResumes ? "/resumes" : "/"}#${preset.id}`}>
            {fromResumes ? "返回我的简历" : "返回模板库"}
          </Link>
        </Button>

        <div className="flex flex-col items-start gap-2">
          <Badge variant="secondary">{preset.badge}</Badge>
          <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">{preset.name}</h1>
        </div>

        <div className="grid gap-1.5">
          <p>{preset.tagline}。</p>
          <p className="text-muted-foreground text-sm">适用场景 · {preset.scenario}</p>
        </div>

        <div className="grid w-full gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">试色与排版预览</span>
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
            onUpdate={handleUpdate}
          />
          <Field>
            <FieldLabel>页边距与间距</FieldLabel>
            <ToggleGroup
              type="single"
              variant="outline"
              value={effectiveStyle.spacing}
              aria-label="页边距与间距"
              onValueChange={(value) => {
                if (value === "compact" || value === "standard" || value === "relaxed") {
                  handleUpdate("spacing", value as ResumeSpacingPreset);
                }
              }}
            >
              <ToggleGroupItem value="compact">紧凑</ToggleGroupItem>
              <ToggleGroupItem value="standard">标准</ToggleGroupItem>
              <ToggleGroupItem value="relaxed">宽松</ToggleGroupItem>
            </ToggleGroup>
          </Field>
        </div>

        <UseTemplateButton
          templateId={preset.id}
          styleOverrides={overrides}
          label={hasOverrides ? "按此配置创建" : "使用模板"}
        />
      </section>

      <div className="bg-muted/60 rounded-lg p-4 md:p-6">
        <div className="shadow-sm" data-nosnippet>
          <PaperPreview
            templateId={preset.id}
            content={previewContent}
            linkProfiles={false}
            placeholder={<TemplateSample preset={preset} priority />}
          />
        </div>
      </div>
    </div>
  );
}
