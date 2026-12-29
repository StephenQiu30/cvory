"use client";

import { useState, type ComponentProps } from "react";
import { FileUp } from "lucide-react";
import { DialogPanel } from "@/components/shared/dialogs";
import { FieldInput } from "@/components/shared/form-controls";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  importPrivacy,
  resumeImportExtensions,
  resumeImportHint,
} from "@/lib/storage/import-formats";
import { validateFile } from "@/lib/storage/read-import";
import { useResumeImport, type ResumeImport } from "./use-resume-import";
import { ImportReview, reviewDescription } from "./import-review";

export function ImportForm({
  importer,
  disabled,
  onCancelInline,
  replacement,
}: {
  importer: ResumeImport;
  disabled?: boolean;
  onCancelInline?: () => void;
  replacement?: ComponentProps<typeof ImportReview>["replacement"];
}) {
  const [mode, setMode] = useState("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const { busy, parsed } = importer;
  const error = file ? validateFile(file) : "";
  if (parsed)
    return (
      <ImportReview
        importer={importer}
        parsed={parsed}
        disabled={disabled}
        replacement={replacement}
        onBack={() => setFile(null)}
      />
    );
  const cancel = (
    <Button variant="outline" type="button" onClick={onCancelInline}>
      取消
    </Button>
  );
  const actions = (
    <>
      {onCancelInline ? cancel : <DialogClose asChild>{cancel}</DialogClose>}
      <PendingButton
        busy={busy}
        disabled={disabled || (mode === "file" ? !file || !!error : !text.trim())}
        type="submit"
      >
        {busy ? "正在识别…" : "识别并预览"}
      </PendingButton>
    </>
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const source = mode === "file" ? file : text;
        if (source && !disabled) void importer.read(source);
      }}
    >
      <FieldGroup>
        {onCancelInline && <FieldDescription>{importPrivacy}</FieldDescription>}
        <Field>
          <ToggleGroup
            disabled={busy}
            aria-label="导入方式"
            className="w-full"
            type="single"
            variant="outline"
            value={mode}
            onValueChange={(value) => {
              if (value) {
                setMode(value);
                setFile(null);
              }
            }}
          >
            <ToggleGroupItem value="file" className="mobile-control flex-1">
              文件
            </ToggleGroupItem>
            <ToggleGroupItem
              value="text"
              className="mobile-control flex-1"
              aria-label="粘贴文本 / Markdown"
            >
              粘贴文本
            </ToggleGroupItem>
          </ToggleGroup>
        </Field>
        {mode === "file" ? (
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="resume-import-file" className="sr-only">
              简历文件
            </FieldLabel>
            <FieldInput
              type="file"
              id="resume-import-file"
              accept={resumeImportExtensions.join(",")}
              disabled={busy}
              aria-invalid={!!error}
              aria-describedby={
                error ? "resume-import-error resume-import-hint" : "resume-import-hint"
              }
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <FieldDescription id="resume-import-hint">{resumeImportHint}</FieldDescription>
            {error && <FieldError id="resume-import-error">{error}</FieldError>}
          </Field>
        ) : (
          <Field>
            <FieldLabel htmlFor="resume-import-text" className="sr-only">
              粘贴简历正文
            </FieldLabel>
            <Textarea
              id="resume-import-text"
              value={text}
              disabled={busy}
              onChange={(event) => setText(event.target.value)}
              placeholder="粘贴简历正文或 Markdown"
              className="min-h-40"
            />
          </Field>
        )}
        {onCancelInline ? (
          <div className="flex items-center justify-end gap-2">{actions}</div>
        ) : (
          <DialogFooter>{actions}</DialogFooter>
        )}
      </FieldGroup>
    </form>
  );
}

export function ResumeImportDialog({
  disabled,
  onCancelInline,
}: {
  disabled?: boolean;
  onCancelInline?: () => void;
}) {
  const importer = useResumeImport("classic-single");
  const form = (
    <ImportForm importer={importer} disabled={disabled} onCancelInline={onCancelInline} />
  );
  if (onCancelInline) return form;
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) importer.cancel();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="secondary" disabled={disabled}>
          <FileUp data-icon="inline-start" />
          导入简历
        </Button>
      </DialogTrigger>
      <DialogPanel size={importer.parsed ? "paper" : "large"}>
        <DialogHeader>
          <DialogTitle>{importer.parsed ? "核对导入内容" : "导入简历"}</DialogTitle>
          <DialogDescription>
            {importer.parsed ? reviewDescription : importPrivacy}
          </DialogDescription>
        </DialogHeader>
        {form}
      </DialogPanel>
    </Dialog>
  );
}
