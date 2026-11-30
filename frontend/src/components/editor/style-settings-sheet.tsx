"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
  FieldDescription,
} from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type {
  ResumeSpacingPreset,
  StyleOverrides,
  SupportedTemplateId,
} from "@/lib/contract/contract";
import { RESUME_TEMPLATE_PRESETS, resolveEffectiveStyle } from "@/lib/templates/presets";

import { TypographyControls, type UpdateStyle } from "./typography-controls";

export type StyleSettingsView = "template" | "typography" | null;

interface StyleSettingsSheetProps {
  readonly onCloseAutoFocus: (event: Event) => void;
  readonly view: StyleSettingsView;
  readonly onViewChange: (view: StyleSettingsView) => void;
  readonly templateId: SupportedTemplateId;
  readonly overrides: StyleOverrides;
  readonly onChangeTemplate: (templateId: SupportedTemplateId) => void;
  readonly onUpdateOverride: UpdateStyle;
  readonly onResetDefaults: () => void;
}

export function StyleSettingsSheet({
  onCloseAutoFocus,
  view,
  onViewChange,
  templateId,
  overrides,
  onChangeTemplate,
  onUpdateOverride,
  onResetDefaults,
}: StyleSettingsSheetProps) {
  const detail = view === "typography";
  const effective = resolveEffectiveStyle(templateId, overrides);
  const hasOverrides = Object.values(overrides).some((v) => v !== undefined && v !== null);

  return (
    <Sheet
      open={view !== null}
      onOpenChange={(open) => {
        if (!open) onViewChange(null);
      }}
    >
      <SheetContent onCloseAutoFocus={onCloseAutoFocus} side="right" className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{detail ? "调整排版" : "模板与排版"}</SheetTitle>
          <SheetDescription>
            只影响当前简历。切换模板时保留你主动改过的项，其余跟随新模板默认值。
          </SheetDescription>
        </SheetHeader>

        <FieldGroup className="px-4 pb-4">
          {!detail ? (
            <>
              <FieldSet>
                <FieldLegend>当前纸样模板</FieldLegend>
                <ToggleGroup
                  type="single"
                  variant="default"
                  value={templateId}
                  aria-label="当前纸样模板"
                  onValueChange={(value) => {
                    const preset = RESUME_TEMPLATE_PRESETS.find((item) => item.id === value);
                    if (preset) onChangeTemplate(preset.id);
                  }}
                >
                  {RESUME_TEMPLATE_PRESETS.map((preset) => (
                    <ToggleGroupItem key={preset.id} value={preset.id}>
                      {preset.name}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <FieldDescription>
                  {RESUME_TEMPLATE_PRESETS.find((preset) => preset.id === templateId)?.tagline}
                </FieldDescription>
              </FieldSet>
              <Button variant="secondary" onClick={() => onViewChange("typography")}>
                调整排版
              </Button>
            </>
          ) : (
            <>
              <FieldGroup>
                <TypographyControls
                  style={effective}
                  overrides={overrides}
                  onUpdate={onUpdateOverride}
                />
                <Field>
                  <FieldLabel htmlFor="style-spacing">
                    页边距与间距 {overrides.spacing ? "· 已自定义" : "· 跟随模板"}
                  </FieldLabel>
                  <Select
                    value={effective.spacing}
                    onValueChange={(v) => onUpdateOverride("spacing", v as ResumeSpacingPreset)}
                  >
                    <SelectTrigger id="style-spacing" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="compact">紧凑</SelectItem>
                        <SelectItem value="standard">标准</SelectItem>
                        <SelectItem value="relaxed">宽松</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </FieldGroup>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!hasOverrides}
                onClick={onResetDefaults}
                className="w-full"
              >
                <RotateCcw data-icon="inline-start" />
                恢复模板默认排版
              </Button>
              <Button onClick={() => onViewChange(null)}>完成</Button>
            </>
          )}
        </FieldGroup>
      </SheetContent>
    </Sheet>
  );
}
