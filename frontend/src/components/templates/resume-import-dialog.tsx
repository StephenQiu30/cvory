"use client";

import { isAxiosError } from "axios";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { importResumeContentApiResumesImportPost } from "@/api/resumes";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { createLocalDraft } from "@/lib/storage/local-drafts";
import { parseImportedResume } from "@/lib/storage/resume-import";

import {
  resumeImportExtensions,
  resumeImportMaxMb,
  resumeImportHint,
} from "@/lib/storage/import-formats";

function validateFile(file: File) {
  if (!resumeImportExtensions.some((extension) => file.name.toLowerCase().endsWith(extension)))
    return "请选择 Word、TXT、Markdown 或 PDF 文件。";
  if (!file.size) return "这个文件是空的，请选择有简历正文的文件。";
  if (file.size > resumeImportMaxMb * 1024 * 1024)
    return `文件超过 ${resumeImportMaxMb} MB，请缩小文件后再导入。`;
  return "";
}

function importError(cause: unknown) {
  if (isAxiosError(cause)) {
    const detail = cause.response?.data?.detail;
    if (typeof detail === "string" && cause.response?.status !== 500) return detail;
    return "暂时无法读取简历，请检查网络后重试。";
  }
  return cause instanceof Error ? cause.message : "导入失败，请重新选择文件。";
}

export function ResumeImportDialog({
  disabled,
  prominent = false,
  onCancelInline,
}: {
  disabled: boolean;
  prominent?: boolean;
  onCancelInline?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function changeOpen(next: boolean) {
    if (!next) {
      request.current?.abort();
      request.current = null;
      setBusy(false);
      setFile(null);
      setError("");
    }
    setOpen(next);
  }

  async function importFile(event: FormEvent) {
    event.preventDefault();
    if (!file || request.current || validateFile(file)) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setBusy(true);
    try {
      // The generated multipart signature represents OpenAPI binary fields as strings.
      const { text, format } = await importResumeContentApiResumesImportPost(
        { file: file as unknown as string },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      const content = parseImportedResume(text, format);
      const title =
        file.name
          .replace(/\.[^.]+$/, "")
          .trim()
          .slice(0, 120) || "导入的简历";
      const draft = createLocalDraft("classic-single", title, content);
      changeOpen(false);
      router.push(`/resume/${draft.id}`);
    } catch (cause) {
      if (!controller.signal.aborted) setError(importError(cause));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  const importDisclosure = "文件上传后提取正文，草稿保存在本机。";
  const actions = (
    <>
      <Button
        variant="ghost"
        type="button"
        onClick={() => {
          changeOpen(false);
          onCancelInline?.();
        }}
      >
        取消
      </Button>

      <Button disabled={busy || !file || !!validateFile(file)} type="submit">
        {busy && <Spinner data-icon="inline-start" />}
        {busy ? "正在导入…" : "导入并编辑"}
      </Button>
    </>
  );
  const form = (
    <form onSubmit={importFile}>
      <FieldGroup>
        {onCancelInline && <FieldDescription>{importDisclosure}</FieldDescription>}
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor="resume-import-file">简历文件</FieldLabel>
          <Input
            type="file"
            id="resume-import-file"
            accept={resumeImportExtensions.join(",")}
            disabled={busy}
            aria-invalid={!!error}
            aria-describedby={
              error ? "resume-import-error resume-import-hint" : "resume-import-hint"
            }
            onChange={(event) => {
              const selected = event.target.files?.[0] ?? null;
              setFile(selected);
              setError(selected ? validateFile(selected) : "");
            }}
          />
          <FieldDescription id="resume-import-hint">{resumeImportHint}</FieldDescription>
          {error && <FieldError id="resume-import-error">{error}</FieldError>}
        </Field>
        {onCancelInline ? (
          <div className="flex items-center justify-end gap-2">{actions}</div>
        ) : (
          <DialogFooter>{actions}</DialogFooter>
        )}
      </FieldGroup>
    </form>
  );
  if (onCancelInline) return form;
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={prominent ? "outline" : "ghost"}
          size={prominent ? "lg" : "sm"}
          disabled={disabled}
        >
          导入简历
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>导入简历</DialogTitle>
          <DialogDescription>{importDisclosure}</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
