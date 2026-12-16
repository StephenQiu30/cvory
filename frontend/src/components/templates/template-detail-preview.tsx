"use client";

import { useState } from "react";
import Link from "next/link";
import { Expand, RotateCcw } from "lucide-react";
import { TypographyControls, type UpdateStyle } from "@/components/editor/typography-controls";
import { PaperPreview } from "@/components/preview/paper-preview";
import { TemplateSample } from "@/components/templates/template-sample";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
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
    <div className="grid gap-5 md:grid-cols-[2fr_3fr] md:items-start md:gap-x-12">
      <section className="contents md:sticky md:top-20 md:flex md:flex-col md:items-start md:gap-5">
        <Button asChild variant="ghost" size="sm" className="justify-self-start">
          <Link href={`${fromResumes ? "/resumes" : "/"}#${preset.id}`}>
            {fromResumes ? "返回我的简历" : "返回模板库"}
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-start">
          <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">{preset.name}</h1>
          <Badge variant="secondary">{preset.badge}</Badge>
        </div>

        <div className="grid gap-1.5">
          <p className="hidden md:block">{preset.tagline}。</p>
          <p className="text-muted-foreground text-sm">{preset.scenario}</p>
          {preset.source && (
            <p className="text-muted-foreground text-xs">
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
            </p>
          )}
        </div>

        <FieldGroup className="order-2 w-full gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">排版设置</span>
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
          <FieldSet>
            <FieldLegend variant="label">页边距与间距</FieldLegend>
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
          </FieldSet>
        </FieldGroup>

        <div className="bg-background sticky bottom-0 z-10 order-3 flex w-full items-center justify-between gap-2 py-3 md:static md:py-0">
          <span className="text-muted-foreground text-sm md:hidden">{preset.tagline}</span>
          <UseTemplateButton
            templateId={preset.id}
            styleOverrides={overrides}
            label={hasOverrides ? "按此配置创建" : "使用模板"}
          />
        </div>
      </section>
      <div className="bg-muted/50 relative order-1 min-w-0 rounded-xl border p-4 md:p-6">
        <Dialog>
          <DialogTrigger asChild>
            <Button
              variant="secondary"
              size="icon"
              className="absolute top-2 right-2 z-10 md:hidden"
              aria-label="放大纸样"
            >
              <Expand />
            </Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined} className="flex max-h-[90dvh] flex-col">
            <DialogHeader>
              <DialogTitle>{preset.name}</DialogTitle>
            </DialogHeader>
            <div
              className="min-h-0 overflow-auto"
              role="region"
              aria-label="放大纸样，可横向滚动"
              tabIndex={0}
            >
              <div className="w-[210mm]">
                <PaperPreview
                  templateId={preset.id}
                  content={previewContent}
                  linkProfiles={false}
                />
              </div>
            </div>
          </DialogContent>
        </Dialog>
        <div className="mx-auto max-w-[min(100%,32svh)] shadow-sm md:max-w-none" data-nosnippet>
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
