"use client";

import { useId, type ComponentProps } from "react";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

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
      <Input
        className="min-w-0 max-[820px]:min-h-11"
        id={inputId}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? inputId + "-error" : undefined}
        {...props}
      />
      {error && <FieldError id={inputId + "-error"}>{error}</FieldError>}
    </Field>
  );
}
