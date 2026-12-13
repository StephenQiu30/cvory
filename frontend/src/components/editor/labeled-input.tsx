"use client";

import { useId, type ComponentProps } from "react";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function LabeledInput({
  label,
  id,
  ...props
}: ComponentProps<typeof Input> & { label: string }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <Field
      data-disabled={props.disabled || undefined}
      data-invalid={props["aria-invalid"] || undefined}
    >
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      <Input id={inputId} {...props} />
    </Field>
  );
}
