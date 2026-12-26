"use client";

import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { FormDialog } from "./dialogs";
import { NameInput } from "./form-controls";

export function NameDialog({
  kind,
  initialValue = "",
  children,
  onSave,
  ...props
}: {
  kind: "resume" | "section" | "new-section";
  initialValue?: string;
  children?: ReactNode;
  busy?: boolean;
  error?: string;
  onSave: (name: string) => void;
  onDismiss: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [value, setValue] = useState(initialValue);
  const adding = kind === "new-section";
  const resume = kind === "resume";
  return (
    <FormDialog
      title={adding ? "添加章节" : resume ? "重命名简历" : "重命名章节"}
      description={adding && "新章节确认后才会保存。隐藏的内容可以直接恢复。"}
      disabled={!value.trim()}
      onSubmit={() => onSave(value.trim())}
      submitLabel={
        adding ? (
          <>
            <Plus data-icon="inline-start" />
            开始试填
          </>
        ) : (
          "保存名称"
        )
      }
      {...props}
    >
      {children}
      <NameInput
        kind={kind}
        id={resume ? "resume-rename-input" : undefined}
        autoFocus={!adding}
        value={value}
        disabled={props.busy}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
        }}
      />
    </FormDialog>
  );
}
