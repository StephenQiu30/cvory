"use client";

import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useScreenLayout } from "@/components/layout/use-screen-layout";
import { FieldSelect } from "@/components/shared/form-controls";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SelectItem } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { isMonth, normalizeMonth } from "@/lib/storage/authoring";

interface Props {
  name: "start_month" | "end_month";
  value: string;
  other: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

const months = Array.from({ length: 12 }, (_, i) => i + 1);
const monthValue = (year: number, month: number) =>
  String(year).padStart(4, "0") + "-" + String(month).padStart(2, "0");

// The document stores a calendar month. No date, timezone or day-of-month conversion is involved.
export function MonthPicker({ name, value, other, error, disabled, onChange }: Props) {
  const id = "entry-" + name;
  const end = name === "end_month";
  const mobile = useScreenLayout() === "mobile";
  const label = end ? "结束月份" : "开始月份";
  const [open, setOpen] = useState(false);
  const min = end && isMonth(other) ? other : "";
  const display = disabled ? "至今" : isMonth(value) ? value.replace("-", " 年 ") + " 月" : value;
  function choose(next: string) {
    if (next !== value) onChange(next);
    setOpen(false);
  }
  return (
    <Field
      className="min-w-0"
      data-disabled={disabled || undefined}
      data-invalid={!!error || undefined}
    >
      <FieldLabel id={id + "-label"} htmlFor={id}>
        {label}
      </FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className="w-full min-w-0 justify-between max-[821px]:min-h-11 @min-[33rem]/form:min-h-10"
            disabled={disabled}
            aria-labelledby={id + "-label " + id + "-value"}
            aria-describedby={error ? id + "-error" : undefined}
            aria-invalid={!!error || undefined}
            onPaste={(event) => {
              const pasted = normalizeMonth(event.clipboardData.getData("text"));
              if (isMonth(pasted) && pasted >= min) {
                event.preventDefault();
                choose(pasted);
              }
            }}
          >
            <span id={id + "-value"} className="truncate tabular-nums">
              {display || <span className="text-muted-foreground">选择月份</span>}
            </span>
            <CalendarDays data-icon="inline-end" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align={end ? "end" : "start"}
          aria-label={"选择" + label}
          collisionPadding={{ top: 10, right: 10, bottom: mobile ? 80 : 10, left: 10 }}
          onOpenAutoFocus={(event) => {
            const menu = event.target;
            if (!(menu instanceof HTMLElement)) return;
            const month =
              menu.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]:enabled') ??
              menu.querySelector<HTMLElement>('[role="radio"]:enabled');
            if (month) {
              event.preventDefault();
              month.focus({ preventScroll: true });
            }
          }}
          className="max-h-[var(--radix-popover-content-available-height)] max-w-[calc(100vw-1.25rem)] overflow-y-auto"
        >
          <MonthMenu value={value} other={other} min={min} choose={choose} />
        </PopoverContent>
      </Popover>
      {error && <FieldError id={id + "-error"}>{error}</FieldError>}
    </Field>
  );
}

function MonthMenu({
  value,
  other,
  min,
  choose,
}: Pick<Props, "value" | "other"> & {
  min: string;
  choose: (value: string) => void;
}) {
  const now = new Date();
  const current = monthValue(now.getFullYear(), now.getMonth() + 1);
  const initial = isMonth(value) ? value : isMonth(other) ? other : current;
  const lower = Number(min.slice(0, 4));
  const initialYear = Math.max(lower, Number(initial.slice(0, 4)));
  const [year, setYear] = useState(initialYear);
  const [yearBar, setYearBar] = useState<HTMLDivElement | null>(null);
  // Keep outlying imported years selectable without mounting thousands of options.
  const years = new Set([initialYear]);
  if (min) years.add(lower);
  for (let y = now.getFullYear() + 15; y >= Math.max(1900, lower); y--) years.add(y);
  const options = Array.from(years).sort((a, b) => b - a);
  const index = options.indexOf(year);
  return (
    <>
      <div ref={setYearBar} className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="上一年"
          className="max-[821px]:size-11"
          disabled={index >= options.length - 1}
          onClick={() => setYear(options[index + 1])}
        >
          <ChevronLeft />
        </Button>
        <FieldSelect
          label="年份"
          container={yearBar}
          position="popper"
          contentClassName="max-h-[min(17rem,var(--radix-select-content-available-height))]"
          value={String(year)}
          onValueChange={(v) => setYear(Number(v))}
        >
          {options.map((y) => (
            <SelectItem key={y} value={String(y)}>
              {y} 年
            </SelectItem>
          ))}
        </FieldSelect>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="下一年"
          className="max-[821px]:size-11"
          disabled={index <= 0}
          onClick={() => setYear(options[index - 1])}
        >
          <ChevronRight />
        </Button>
      </div>
      <ToggleGroup
        type="single"
        role="radiogroup"
        aria-label={year + " 年的月份"}
        onKeyDownCapture={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          const cells = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')
          );
          const at = cells.findIndex((cell) => cell === event.target);
          if (at < 0) return;
          event.preventDefault();
          event.stopPropagation();
          cells[at + (event.key === "ArrowUp" ? -4 : 4)]?.focus();
        }}
        className="grid w-full grid-cols-4"
        value={value}
        onValueChange={(v) => choose(v || value)}
      >
        {months.map((m) => {
          const v = monthValue(year, m);
          return (
            <ToggleGroupItem
              key={m}
              value={v}
              disabled={v < min}
              className="h-10 max-[821px]:min-h-11"
            >
              {m} 月
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          className="max-[821px]:min-h-11"
          disabled={!value}
          onClick={() => choose("")}
        >
          清空
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="max-[821px]:min-h-11"
          disabled={current < min}
          onClick={() => choose(current)}
        >
          本月
        </Button>
      </div>
    </>
  );
}
