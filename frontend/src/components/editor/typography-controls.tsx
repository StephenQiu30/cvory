"use client";

import { useId, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuGroup,
} from "@/components/ui/dropdown-menu";
import { LINE_HEIGHTS } from "@/lib/templates/smart-one-page";
import { ACCENT_COLOR_PRESETS } from "@/lib/templates/presets";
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
  compact = false,
}: TypographyControlsProps) {
  const Group = compact ? "div" : FieldGroup;
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const color = style.accent_color;
  const swatchName =
    ACCENT_COLOR_PRESETS.find((s) => s.value.toLowerCase() === color.toLowerCase())?.name ?? color;
  return (
    <Group
      role="group"
      aria-label="纸面排版"
      className={cn(
        compact
          ? "flex w-auto flex-row flex-wrap items-center justify-center gap-0"
          : "grid grid-cols-2 gap-4"
      )}
    >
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
                  title={name}
                  aria-label={name + "，当前为" + caption}
                >
                  {caption.replace("思源", "").replace(" 倍", "")}
                  <ChevronDown data-icon="inline-end" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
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
              </DropdownMenuContent>
            </DropdownMenu>
          );
        return (
          <Field key={key} className="min-w-0">
            <FieldLabel htmlFor={id + key}>{name}</FieldLabel>
            <Select value={String(overrides[key] ?? inherit)} onValueChange={choose}>
              <SelectTrigger id={id + key} className="w-full max-[820px]:min-h-11">
                <SelectValue>{options.find(([v]) => v === selected)?.[1]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={inherit}>跟随模板</SelectItem>
                  {options.map(([v, name]) => (
                    <SelectItem key={v} value={v}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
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
              className={cn(!compact && "w-full justify-between max-[820px]:min-h-11")}
              aria-label={`主题色，当前为${swatchName}`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-3 shrink-0 rounded-sm"
                  style={{ backgroundColor: color }}
                />
                {!compact && <span className="truncate">{swatchName}</span>}
                <ChevronDown data-icon="inline-end" />
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup
              value={overrides.accent_color ?? inherit}
              onValueChange={(v) => onUpdate("accent_color", v === inherit ? null : v)}
            >
              <DropdownMenuRadioItem value={inherit}>跟随模板</DropdownMenuRadioItem>
              {ACCENT_COLOR_PRESETS.map((c) => (
                <DropdownMenuRadioItem key={c.value} value={c.value}>
                  <span
                    aria-hidden
                    className="size-3 rounded-sm"
                    style={{ backgroundColor: c.value }}
                  />
                  {c.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => picker.current?.click()}>
                自定义颜色…
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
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
