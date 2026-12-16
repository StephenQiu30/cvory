"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Check, LayoutTemplate, RotateCcw, SlidersHorizontal } from "lucide-react";
import { PaperPreview } from "@/components/preview/paper-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  hasVisibleResumeContent,
  type ResumeContent,
  type StyleOverrides,
  type SupportedTemplateId,
} from "@/lib/contract/contract";
import {
  FICTIONAL_SAMPLE_RESUME,
  getTemplatePreset,
  hasStyleOverrides,
  RESUME_TEMPLATE_PRESETS,
  resolveEffectiveStyle,
} from "@/lib/templates/presets";
import { TypographyControls, type UpdateStyle } from "./typography-controls";

export type StyleSettingsView = "template" | "typography" | null;

interface StyleSettingsSheetProps {
  readonly onCloseAutoFocus: (event: Event) => void;
  readonly view: StyleSettingsView;
  readonly onViewChange: (view: StyleSettingsView) => void;
  readonly templateId: SupportedTemplateId;
  readonly content: ResumeContent;
  readonly overrides: StyleOverrides;
  readonly onChangeTemplate: (templateId: SupportedTemplateId) => void;
  readonly onUpdateOverride: UpdateStyle;
  readonly onResetDefaults: () => void;
}

function TemplateChoices({
  content,
  templateId,
  onChangeTemplate,
}: Pick<StyleSettingsSheetProps, "content" | "templateId" | "onChangeTemplate">) {
  return (
    <ToggleGroup
      type="single"
      className="grid w-full grid-cols-2 items-start gap-x-3 gap-y-5 sm:gap-x-5"
      value={templateId}
      aria-label="当前纸样模板"
      onValueChange={(value) => {
        const preset = RESUME_TEMPLATE_PRESETS.find((item) => item.id === value);
        if (preset) onChangeTemplate(preset.id);
      }}
    >
      {RESUME_TEMPLATE_PRESETS.map((preset) => (
        <div
          key={preset.id}
          className="focus-within:ring-ring relative grid min-w-0 gap-2 rounded-lg focus-within:ring-2 focus-within:ring-offset-2"
        >
          <div
            className={cn(
              "rounded-lg border p-3",
              preset.id === templateId ? "border-foreground bg-muted" : "bg-muted/50"
            )}
            inert
            aria-hidden
          >
            <div className="aspect-[210/297] overflow-hidden shadow-sm">
              <PaperPreview
                templateId={preset.id}
                content={content}
                showPageBreaks={false}
                linkProfiles={false}
              />
            </div>
          </div>
          <div className="grid min-w-0 gap-1">
            <ToggleGroupItem
              value={preset.id}
              aria-label={preset.name}
              className="min-w-0 cursor-pointer justify-between gap-1 after:absolute after:inset-0"
            >
              {preset.name}
              {preset.id === templateId ? (
                <Badge>
                  <Check data-icon="inline-start" aria-hidden />
                  <span className="hidden sm:inline">已选</span>
                </Badge>
              ) : (
                <Badge variant="outline" className="hidden sm:inline-flex">
                  {preset.badge}
                </Badge>
              )}
            </ToggleGroupItem>
            <p className="text-muted-foreground px-2 text-xs leading-relaxed">{preset.tagline}</p>
          </div>
        </div>
      ))}
    </ToggleGroup>
  );
}

// Mount the paper copies only while the sheet is open.
function StylePanel({
  view,
  onViewChange,
  templateId,
  content,
  overrides,
  onChangeTemplate,
  onUpdateOverride,
  onResetDefaults,
}: Omit<StyleSettingsSheetProps, "onCloseAutoFocus">) {
  const effective = resolveEffectiveStyle(templateId, overrides);
  const hasOverrides = hasStyleOverrides(overrides);
  const hasDraft = hasVisibleResumeContent(content);
  const [sample, setSample] = useState(false);
  const useDraft = hasDraft && !sample;
  const paper = useDraft
    ? content
    : { ...FICTIONAL_SAMPLE_RESUME.content, style_overrides: overrides };
  const selected = getTemplatePreset(templateId);

  return (
    <>
      <SheetHeader className="shrink-0">
        <SheetTitle>模板与排版</SheetTitle>
        <SheetDescription>
          {hasDraft
            ? "切换模板保留自定义排版。示例仅供对比。"
            : "空稿使用示例预览，示例内容不会写入简历。"}
        </SheetDescription>
      </SheetHeader>
      <Tabs
        value={view ?? "template"}
        onValueChange={(value) => {
          if (value === "template" || value === "typography") onViewChange(value);
        }}
        className="min-h-0 min-w-0 flex-1 gap-4 px-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList className="w-full shrink-0 sm:max-w-xs" aria-label="设置类型">
            <TabsTrigger value="template">
              <LayoutTemplate data-icon="inline-start" />
              模板风格
            </TabsTrigger>
            <TabsTrigger value="typography">
              <SlidersHorizontal data-icon="inline-start" />
              调整排版
            </TabsTrigger>
          </TabsList>
          {hasDraft && (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="试排内容"
              value={sample ? "sample" : "draft"}
              onValueChange={(v) => {
                if (v) setSample(v === "sample");
              }}
            >
              <ToggleGroupItem value="draft">当前简历</ToggleGroupItem>
              <ToggleGroupItem value="sample">示例简历</ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>
        <TabsContent value="template" className="min-h-0 overflow-y-auto overscroll-contain p-1">
          <TemplateChoices
            templateId={templateId}
            content={paper}
            onChangeTemplate={onChangeTemplate}
          />
        </TabsContent>
        <TabsContent value="typography" className="min-h-0 overflow-y-auto overscroll-contain p-1">
          <div className="grid gap-5 sm:grid-cols-[16rem_minmax(0,1fr)] sm:items-start">
            <FieldGroup className="sm:sticky sm:top-1">
              <TypographyControls
                style={effective}
                overrides={overrides}
                onUpdate={onUpdateOverride}
              />
              <FieldSet>
                <FieldLegend variant="label">页边距与间距</FieldLegend>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  spacing={0}
                  aria-label="页边距与间距"
                  className="w-full"
                  value={effective.spacing}
                  onValueChange={(value) => {
                    if (value === "compact" || value === "standard" || value === "relaxed")
                      onUpdateOverride("spacing", value);
                  }}
                >
                  <ToggleGroupItem value="compact" className="flex-1">
                    紧凑
                  </ToggleGroupItem>
                  <ToggleGroupItem value="standard" className="flex-1">
                    标准
                  </ToggleGroupItem>
                  <ToggleGroupItem value="relaxed" className="flex-1">
                    宽松
                  </ToggleGroupItem>
                </ToggleGroup>
              </FieldSet>
            </FieldGroup>
            <Card size="sm" aria-label="排版预览" className="min-w-0">
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2" aria-live="polite">
                  <span>{selected.name} · A4</span>
                  <Badge variant="outline">{useDraft ? "当前简历" : "示例简历"}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="bg-muted/50 rounded-lg p-3">
                  <div className="shadow-sm">
                    <PaperPreview templateId={templateId} content={paper} linkProfiles={false} />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
      <SheetFooter className="shrink-0 flex-row items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!hasOverrides}
          onClick={onResetDefaults}
        >
          <RotateCcw data-icon="inline-start" />
          恢复模板默认排版
        </Button>
        <SheetClose asChild>
          <Button type="button">完成</Button>
        </SheetClose>
      </SheetFooter>
    </>
  );
}

export function StyleSettingsSheet({ onCloseAutoFocus, ...props }: StyleSettingsSheetProps) {
  return (
    <Sheet
      open={props.view !== null}
      onOpenChange={(open) => {
        if (!open) props.onViewChange(null);
      }}
    >
      <SheetContent
        onCloseAutoFocus={onCloseAutoFocus}
        side="right"
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-[46rem]"
      >
        <StylePanel {...props} />
      </SheetContent>
    </Sheet>
  );
}
