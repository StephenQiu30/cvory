"use client";

import { ActionMenuContent } from "@/components/shared/action-menu";
import { FieldSelect } from "@/components/shared/form-controls";
import { ColorSwatch, ColorOption } from "./color-swatch";
import { SelectItem } from "@/components/ui/select";
import { useId, useRef } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuGroup,
} from "@/components/ui/dropdown-menu";
import { LINE_HEIGHTS } from "@/lib/templates/smart-one-page";
import { ACCENT_COLOR_PRESETS, PAPER_SCHEMES, matchingScheme } from "@/lib/templates/presets";
import type { ResumeStyleSettings, StyleOverrides } from "@/lib/contract/contract";

export type UpdateStyle = <K extends keyof StyleOverrides>(
  key: K,
  value: StyleOverrides[K]
) => void;
interface TypographyControlsProps {
  style: ResumeStyleSettings;
  overrides: StyleOverrides;
  onUpdate: UpdateStyle;
  onScheme: (style: ResumeStyleSettings) => void;
}

const choices = {
  font_family: [
    ["sans", "思源黑体"],
    ["serif", "思源宋体"],
  ],
  font_size_pt: [9, 10, 11, 12].map((n) => [String(n), n + " pt"]),
  spacing: [
    ["compact", "紧凑"],
    ["standard", "标准"],
    ["relaxed", "宽松"],
  ],
  line_height: LINE_HEIGHTS.map((n) => [String(n), n + " 倍"]),
};
const labels = { font_family: "字体", font_size_pt: "字号", line_height: "行距", spacing: "间距" };
const inherit = "template";

export function TypographyControls({
  style,
  overrides,
  onUpdate,
  onScheme,
}: TypographyControlsProps) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const active = matchingScheme(overrides);
  function chooseScheme(id: string) {
    const scheme = PAPER_SCHEMES.find((p) => p.id === id);
    if (scheme) onScheme(scheme.style);
  }
  const color = style.accent_color;
  const swatchName =
    ACCENT_COLOR_PRESETS.find((s) => s.value.toLowerCase() === color.toLowerCase())?.name ?? color;
  return (
    <FieldGroup role="group" aria-label="纸面排版" className="grid grid-cols-2 gap-4">
      <Field className="col-span-full">
        <FieldLabel id={id + "scheme"}>排版方案</FieldLabel>
        <ToggleGroup
          type="single"
          aria-labelledby={id + "scheme"}
          variant="outline"
          value={active?.id ?? ""}
          onValueChange={chooseScheme}
          className="grid w-full grid-cols-2"
        >
          {PAPER_SCHEMES.map((p) => (
            <ToggleGroupItem
              key={p.id}
              value={p.id}
              title={p.hint}
              className="mobile-control w-full"
            >
              {active?.id === p.id ? (
                <Check data-icon="inline-start" />
              ) : (
                <ColorSwatch color={p.style.accent_color} />
              )}
              {p.name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      {(["font_family", "font_size_pt", "line_height", "spacing"] as const).map((key) => {
        const selected = String(style[key]);
        const options = choices[key].some(([v]) => v === selected)
          ? choices[key]
          : [...choices[key], [selected, selected + " 倍"]];
        const name = labels[key];
        function choose(v: string) {
          if (v === inherit) onUpdate(key, null);
          else if (key === "font_family") onUpdate(key, v === "serif" ? "serif" : "sans");
          else if (key === "font_size_pt")
            onUpdate(key, Number(v) as ResumeStyleSettings["font_size_pt"]);
          else if (key === "spacing") onUpdate(key, v as ResumeStyleSettings["spacing"]);
          else onUpdate(key, Number(v));
        }
        const caption = options.find(([v]) => v === selected)?.[1] ?? selected;
        return (
          <Field key={key} className="min-w-0">
            <FieldLabel htmlFor={id + key}>{name}</FieldLabel>
            <FieldSelect
              value={String(overrides[key] ?? inherit)}
              onValueChange={choose}
              id={id + key}
              displayValue={caption}
            >
              <SelectItem value={inherit}>跟随模板</SelectItem>
              {options.map(([v, name]) => (
                <SelectItem key={v} value={v}>
                  {name}
                </SelectItem>
              ))}
            </FieldSelect>
          </Field>
        );
      })}
      <Field className="col-span-full min-w-0">
        <FieldLabel htmlFor={id + "color"}>主题色</FieldLabel>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              id={id + "color"}
              variant="outline"
              title="主题色"
              className="mobile-control w-full justify-between"
              aria-label={`主题色，当前为${swatchName}`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <ColorSwatch color={color} />
                <span className="truncate">{swatchName}</span>
                <ChevronDown data-icon="inline-end" />
              </span>
            </Button>
          </DropdownMenuTrigger>
          <ActionMenuContent>
            <DropdownMenuRadioGroup
              value={overrides.accent_color ?? inherit}
              onValueChange={(v) => onUpdate("accent_color", v === inherit ? null : v)}
            >
              <DropdownMenuRadioItem value={inherit}>跟随模板</DropdownMenuRadioItem>
              {ACCENT_COLOR_PRESETS.map((c) => (
                <ColorOption key={c.value} value={c.value} name={c.name} />
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => picker.current?.click()}>
                自定义颜色…
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </ActionMenuContent>
        </DropdownMenu>
        <input
          ref={picker}
          type="color"
          tabIndex={-1}
          aria-label="自定义主题色"
          className="sr-only"
          value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#171717"}
          onChange={(e) => onUpdate("accent_color", e.target.value)}
        />
      </Field>
    </FieldGroup>
  );
}
