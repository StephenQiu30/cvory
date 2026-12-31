"use client";
import { useId, useState } from "react";
import { Field, FieldLabel } from "@/components/ui/field";
import { SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FieldSelect, LabeledInput } from "@/components/shared/form-controls";
import { useToast } from "@/components/shared/notifications";
import { Button } from "@/components/ui/button";
import { Check, Copy } from "lucide-react";

export function TextField({
  label,
  value,
  onChange,
  max = 4000,
  placeholder,
  rows,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max?: number | null;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
}) {
  const id = useId();
  const props = {
    id,
    value,
    placeholder,
    maxLength: max ?? undefined,
    disabled,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
  };
  return rows ? (
    <Field className="min-w-0">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea rows={rows} {...props} className="max-h-64 min-w-0 resize-y" />
    </Field>
  ) : (
    <LabeledInput {...props} label={label} />
  );
}

export function Choice({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Field className="min-w-0">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <FieldSelect
        id={id}
        label={label}
        value={value}
        onValueChange={onChange}
        position="popper"
        disabled={disabled}
        contentClassName="max-w-[min(90vw,40rem)]"
      >
        {options.map((item) => (
          <SelectItem
            key={item.value}
            value={item.value}
            className="wrap-anywhere whitespace-normal"
          >
            {item.label}
          </SelectItem>
        ))}
      </FieldSelect>
    </Field>
  );
}

export function CopyButton({
  text,
  label = "复制内容",
  disabled = false,
}: {
  text: string;
  label?: string;
  disabled?: boolean;
}) {
  const toast = useToast();
  const [copied, setCopied] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      toast.success("已复制", "复制不会发送申请。");
    } catch {
      toast.error("复制失败", "请选中文字后手动复制。");
    }
  }
  return (
    <Button
      variant="secondary"
      className="mobile-control"
      disabled={disabled || !text.trim()}
      onClick={copy}
    >
      {text && copied === text ? <Check /> : <Copy />}
      {label}
    </Button>
  );
}
