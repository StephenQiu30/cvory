"use client";

import { ActionMenuContent } from "@/components/shared/action-menu";
import { FieldSelect } from "@/components/shared/form-controls";
import { ColorSwatch, ColorOption } from "./color-swatch";
import { SelectItem } from "@/components/ui/select";
import { useId, useRef } from "react";
import { Check, ChevronDown, Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Field, FieldLabel, FieldGroup, FieldDescription } from "@/components/ui/field";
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
import { cn } from "@/lib/utils";

export type UpdateStyle = <K extends keyof StyleOverrides>(
  key: K,
  value: StyleOverrides[K]
) => void;
interface TypographyControlsProps {
  style: ResumeStyleSettings;
  overrides: StyleOverrides;
  onUpdate: UpdateStyle;
  onScheme: (style: ResumeStyleSettings) => void;
  compact?: boolean;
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
  compact = false,
}: TypographyControlsProps) {
  const Group = compact ? "div" : FieldGroup;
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
    <Group
      role="group"
      aria-label="纸面排版"
      className={cn(
        compact
          ? "flex min-w-0 flex-1 flex-row flex-wrap items-center gap-1 @max-[24rem]/paper-tools:gap-0"
          : "grid grid-cols-2 gap-4"
      )}
    >
      {compact ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              aria-label="排版方案"
              title={active?.name ?? "排版方案"}
            >
              <Palette data-icon="inline-start" />
              <span className="hidden @min-[30rem]/paper-tools:inline">
                {active?.name ?? "方案"}
              </span>
              <ChevronDown data-icon="inline-end" />
            </Button>
          </DropdownMenuTrigger>
          <ActionMenuContent align="start" className="w-60">
            <DropdownMenuRadioGroup value={active?.id ?? ""} onValueChange={chooseScheme}>
              {PAPER_SCHEMES.map((p) => (
                <DropdownMenuRadioItem key={p.id} value={p.id}>
                  <ColorSwatch color={p.style.accent_color} />
                  {p.name}
                  <span className="text-muted-foreground ml-auto pl-3 text-xs">
                    {p.style.font_family === "sans" ? "黑体" : "宋体"} · {p.style.font_size_pt} pt
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </ActionMenuContent>
        </DropdownMenu>
      ) : (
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
              <ToggleGroupItem key={p.id} value={p.id} className="mobile-control w-full">
                {active?.id === p.id ? (
                  <Check data-icon="inline-start" />
                ) : (
                  <ColorSwatch color={p.style.accent_color} />
                )}
                {p.name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <FieldDescription role="status">
            {active?.hint ?? "一次设置字体、字号、行距、间距和主题色。"}
          </FieldDescription>
        </Field>
      )}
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
        if (compact)
          return (
            <DropdownMenu key={key}>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  className="@max-[24rem]/paper-tools:gap-0.5 @max-[24rem]/paper-tools:px-1"
                  title={name + " " + caption}
                >
                  <span className="text-muted-foreground sr-only @min-[36rem]/paper-tools:not-sr-only">
                    {name}
                  </span>
                  {caption.replace("思源", "").replace(" 倍", "")}
                  <ChevronDown data-icon="inline-end" />
                </Button>
              </DropdownMenuTrigger>
              <ActionMenuContent align="start">
                <DropdownMenuRadioGroup
                  value={String(overrides[key] ?? inherit)}
                  onValueChange={choose}
                >
                  <DropdownMenuRadioItem value={inherit}>跟随模板</DropdownMenuRadioItem>
                  {options.map(([v, title]) => (
                    <DropdownMenuRadioItem value={v} key={v}>
                      {title}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </ActionMenuContent>
            </DropdownMenu>
          );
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
      <Field
        orientation={compact ? "horizontal" : "vertical"}
        className={cn("min-w-0", compact ? "max-w-fit" : "col-span-full")}
      >
        {!compact && <FieldLabel htmlFor={id + "color"}>主题色</FieldLabel>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              id={id + "color"}
              variant={compact ? "ghost" : "outline"}
              size={compact ? "sm" : "default"}
              title="主题色"
              className={!compact ? "mobile-control w-full justify-between" : undefined}
              aria-label={`主题色，当前为${swatchName}`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                {compact && (
                  <span className="text-muted-foreground hidden @min-[36rem]/paper-tools:inline">
                    主题色
                  </span>
                )}
                <ColorSwatch color={color} />
                {!compact && <span className="truncate">{swatchName}</span>}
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
    </Group>
  );
}
