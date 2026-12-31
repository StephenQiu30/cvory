"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const controlSize = "min-w-0 mobile-control";

export function FieldInput({ className, ...props }: ComponentProps<typeof Input>) {
  return <Input className={cn(controlSize, className)} {...props} />;
}

export function AvatarFileInput({
  ref,
  onChoose,
}: {
  ref: ComponentProps<typeof Input>["ref"];
  onChoose: (file: File) => Promise<void>;
}) {
  return (
    <Input
      ref={ref}
      type="file"
      hidden
      accept="image/png,image/jpeg,image/webp"
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void onChoose(file);
      }}
    />
  );
}

export function FieldSelect({
  id,
  label,
  className,
  icon,
  suffix,
  displayValue,
  position,
  container,
  contentClassName,
  children,
  ...props
}: ComponentProps<typeof Select> & {
  id?: string;
  label?: string;
  className?: string;
  icon?: ReactNode;
  suffix?: ReactNode;
  displayValue?: string;
  position?: ComponentProps<typeof SelectContent>["position"];
  container?: ComponentProps<typeof SelectContent>["container"];
  contentClassName?: string;
}) {
  return (
    <Select {...props}>
      <SelectTrigger id={id} aria-label={label} className={cn("w-full", controlSize, className)}>
        {icon}
        <SelectValue>{displayValue}</SelectValue>
        {suffix}
      </SelectTrigger>
      <SelectContent
        aria-label={label}
        position={position}
        container={container}
        className={cn("max-[821px]:[&_[role=option]]:min-h-11", contentClassName)}
      >
        <SelectGroup>{children}</SelectGroup>
      </SelectContent>
    </Select>
  );
}

export function LabeledInput({
  label,
  error,
  wide,
  id,
  ...props
}: ComponentProps<typeof Input> & { label: string; error?: string; wide?: boolean }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <Field
      data-disabled={props.disabled || undefined}
      className={wide ? "col-span-full min-w-0" : "min-w-0"}
      data-invalid={!!error || props["aria-invalid"] || undefined}
    >
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      <FieldInput
        id={inputId}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? inputId + "-error" : undefined}
        {...props}
      />
      {error && <FieldError id={inputId + "-error"}>{error}</FieldError>}
    </Field>
  );
}

export function NameInput({
  kind = "resume",
  ...props
}: Omit<ComponentProps<typeof LabeledInput>, "label" | "maxLength"> & {
  kind?: "resume" | "section" | "new-section";
}) {
  const resume = kind === "resume";
  const adding = kind === "new-section";
  return (
    <LabeledInput
      label={adding ? "自定义章节名称" : resume ? "简历名称" : "章节名称"}
      maxLength={resume ? 120 : 60}
      placeholder={adding ? "例如，开源贡献" : resume ? "例如，软件工程师" : undefined}
      {...props}
    />
  );
}
