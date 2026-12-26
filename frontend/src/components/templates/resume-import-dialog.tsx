"use client";

import { ChevronDown, FileUp } from "lucide-react";
import { isAxiosError } from "axios";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { importResumeContentApiResumesImportPost } from "@/api/resumes";
import { PaperPreview } from "@/components/preview/paper-preview";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { SupportedTemplateId } from "@/lib/contract/contract";
import { createLocalDraft } from "@/lib/storage/local-drafts";
import { reviewImportedResume, summarizeResumeContent } from "@/lib/storage/resume-import";
import {
  resumeImportExtensions,
  resumeImportMaxMb,
  resumeImportHint,
} from "@/lib/storage/import-formats";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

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

interface ParsedDraftCandidate {
  readonly raw: string;
  readonly notice?: string;
  readonly format: string;
  readonly review: ReturnType<typeof reviewImportedResume>;
  readonly suggestedTitle: string;
}

export function ResumeImportDialog({
  disabled = false,
  defaultTemplate = "classic-single",
  onCancelInline,
}: {
  disabled?: boolean;
  defaultTemplate?: SupportedTemplateId;
  onCancelInline?: () => void;
}) {
  const router = useRouter();
  const [opening, navigate] = useTransition();
  const picker = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [sourceMode, setSourceMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [parsed, setParsed] = useState<ParsedDraftCandidate | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [selectedTemplate, setTemplateId] = useState<SupportedTemplateId | null>(null);
  const templateId = selectedTemplate ?? defaultTemplate;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const [pending, setPending] = useState("");
  const [destination, setDestination] = useState("separate");
  const candidate = useMemo(() => {
    if (!parsed) return null;
    const { raw, format, review } = parsed;
    try {
      const { content } = review.pending
        ? reviewImportedResume(raw, format, { text: pending, target: destination })
        : review;
      return { content, summary: summarizeResumeContent(content) };
    } catch {
      return null;
    }
  }, [parsed, pending, destination]);
  function preview(
    raw: string,
    format: string,
    suggestedTitle: string,
    review: ParsedDraftCandidate["review"],
    notice?: string
  ) {
    setParsed({ review, raw, format, suggestedTitle, notice });
    setPending(review.pending);
    setDestination("separate");
    setDraftTitle(suggestedTitle);
  }

  function resetState() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setSourceMode("file");
    setFile(null);
    setPastedText("");
    setParsed(null);
    setDraftTitle("");
    setTemplateId(null);
    setError("");
  }

  function changeOpen(next: boolean) {
    if (!next) resetState();
    setOpen(next);
  }

  function parseSource(event: FormEvent) {
    event.preventDefault();
    if (sourceMode === "text") {
      if (!pastedText.trim()) {
        setError("请粘贴简历正文或 Markdown 内容。");
        return;
      }
      setError("");
      try {
        const format = /^\s*#/m.test(pastedText) ? "md" : "txt";
        const review = reviewImportedResume(pastedText, format);
        const { content } = review;
        const suggestedTitle = content.basics.full_name.trim()
          ? `${content.basics.full_name.trim()}的简历`
          : "导入的简历";
        preview(pastedText, format, suggestedTitle, review);
      } catch (cause) {
        setError(importError(cause));
      }
      return;
    }

    if (file) void readFile(file, false);
  }

  function startDraft(
    template: SupportedTemplateId,
    title: string,
    content: ParsedDraftCandidate["review"]["content"]
  ) {
    const draft = createLocalDraft(template, title, content);
    changeOpen(false);
    navigate(() => router.push(`/resume/${draft.id}`));
  }

  async function readFile(file: File, quick: boolean) {
    if (request.current || opening) return;
    const issue = validateFile(file);
    const pdf = file.name.toLowerCase().endsWith(".pdf");
    if (issue || (quick && !pdf)) {
      if (quick) changeOpen(true);
      setError(issue || "请在这里选择其他格式的简历。");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setError("");
    setBusy(true);
    const title =
      file.name
        .replace(/\.[^.]+$/, "")
        .trim()
        .slice(0, 120) || "导入的简历";
    try {
      if (pdf) {
        const { readResumePdf } = await import("@/lib/storage/pdf-reader");
        if (signal.aborted) return;
        const { text, content, unreadable } = await readResumePdf(file, signal);
        if (signal.aborted) return;
        if (quick && content && !unreadable.length) {
          startDraft(defaultTemplate, title, content);
          return;
        }
        if (quick) changeOpen(true);
        preview(
          text,
          "pdf",
          title,
          content ? { content, pending: "", destinations: [] } : reviewImportedResume(text, "pdf"),
          unreadable.length
            ? `第 ${unreadable.slice(0, 5).join("、")}${unreadable.length > 5 ? " 等" : ""} 页没有可提取的文字，请核对后补充。`
            : content
              ? undefined
              : "部分格式无法确定，请核对章节和原文。"
        );
      } else {
        const { text, format } = await importResumeContentApiResumesImportPost(
          { file },
          { signal }
        );
        if (!signal.aborted) preview(text, format, title, reviewImportedResume(text, format));
      }
    } catch (cause) {
      if (!signal.aborted) {
        if (quick) changeOpen(true);
        setError(importError(cause));
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  function commitParsedDraft(event: FormEvent) {
    event.preventDefault();
    if (!parsed || !candidate) return;
    try {
      const title = (draftTitle.trim() || parsed.suggestedTitle).slice(0, 120);
      startDraft(templateId, title, candidate.content);
    } catch (cause) {
      setError(importError(cause));
    }
  }

  const importDisclosure = parsed
    ? "核对后新建独立本机稿，不会覆盖已有简历。"
    : "PDF 在本机识别，其他文件发送至简序提取正文。也可以直接粘贴文字。";

  const previewActions = (
    <>
      <Button
        variant="outline"
        type="button"
        onClick={() => {
          setParsed(null);
          setFile(null);
          setError("");
        }}
      >
        重新选择
      </Button>
      <Button type="submit" disabled={disabled || !candidate || opening}>
        创建并编辑
      </Button>
    </>
  );

  const previewStep = parsed && (
    <form onSubmit={commitParsedDraft}>
      <FieldGroup className="gap-4">
        {parsed.notice && <FieldDescription role="status">{parsed.notice}</FieldDescription>}
        {candidate && (
          <div className="flex flex-col gap-2 text-sm">
            <p className="flex items-center justify-between gap-2">
              <strong className="min-w-0 truncate">
                {candidate.summary.fullName || "未识别姓名"}
              </strong>
              <span className="text-muted-foreground shrink-0">
                {candidate.summary.contactCount} 项联系方式 · {candidate.summary.itemCount} 条经历
              </span>
            </p>
            <ul className="text-muted-foreground grid gap-1">
              {candidate.content.sections.map((section) => (
                <li key={section.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{section.title}</span>
                  <span className="shrink-0">{section.items.length || 1} 段</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {parsed.review.pending && (
          <>
            <Field data-invalid={!candidate}>
              <FieldLabel htmlFor="resume-unassigned">待归类原文</FieldLabel>
              <Textarea
                value={pending}
                onChange={(e) => setPending(e.target.value)}
                id="resume-unassigned"
                aria-invalid={!candidate}
                aria-describedby={!candidate ? "empty-import" : undefined}
                className="min-h-24"
              />
              {!candidate && <FieldError id="empty-import">请至少保留一项可见内容。</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="resume-destination">加入到</FieldLabel>
              <Select value={destination} onValueChange={setDestination}>
                <SelectTrigger id="resume-destination" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="separate">独立章节 · 补充信息</SelectItem>
                    {parsed.review.destinations.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.title}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </>
        )}
        <details className="text-sm">
          <summary className="cursor-pointer">核对提取原文</summary>
          <div
            className="max-h-40 overflow-y-auto py-2 wrap-anywhere whitespace-pre-wrap"
            tabIndex={0}
          >
            {parsed.raw}
          </div>
        </details>
        <Field>
          <FieldLabel htmlFor="resume-import-title">简历名称</FieldLabel>
          <Input
            id="resume-import-title"
            maxLength={120}
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            placeholder="例如，导入的简历"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="resume-import-template">套用模板</FieldLabel>
          <Select
            value={templateId}
            onValueChange={(value) => setTemplateId(value as SupportedTemplateId)}
          >
            <SelectTrigger id="resume-import-template" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {RESUME_TEMPLATE_PRESETS.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    {preset.name}（{preset.badge}）
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        {candidate && (
          <details className="text-sm">
            <summary className="cursor-pointer">查看排版</summary>
            <div className="mt-2">
              <PaperPreview
                templateId={templateId}
                content={candidate.content}
                linkProfiles={false}
              />
            </div>
          </details>
        )}
        {error && <FieldError>{error}</FieldError>}
        {onCancelInline ? (
          <div className="flex items-center justify-end gap-2">{previewActions}</div>
        ) : (
          <DialogFooter>{previewActions}</DialogFooter>
        )}
      </FieldGroup>
    </form>
  );

  const cancel = (
    <Button variant="outline" type="button" onClick={onCancelInline}>
      取消
    </Button>
  );
  const actions = (
    <>
      {onCancelInline ? cancel : <DialogClose asChild>{cancel}</DialogClose>}
      <Button
        disabled={
          disabled ||
          busy ||
          (sourceMode === "file" ? !file || !!validateFile(file) : !pastedText.trim())
        }
        type="submit"
      >
        {busy && <Spinner data-icon="inline-start" />}
        {busy ? "正在识别…" : "识别并预览"}
      </Button>
    </>
  );

  const form = previewStep ?? (
    <form onSubmit={parseSource}>
      <FieldGroup>
        {onCancelInline && <FieldDescription>{importDisclosure}</FieldDescription>}
        <Field>
          <FieldLabel>导入方式</FieldLabel>
          <ToggleGroup
            disabled={busy}
            aria-label="导入方式"
            type="single"
            size="sm"
            variant="outline"
            value={sourceMode}
            onValueChange={(value) => {
              if (value === "file" || value === "text") {
                setSourceMode(value);
                setFile(null);
                setError("");
              }
            }}
          >
            <ToggleGroupItem value="file">选择文件</ToggleGroupItem>
            <ToggleGroupItem value="text">粘贴文本 / Markdown</ToggleGroupItem>
          </ToggleGroup>
        </Field>

        {sourceMode === "file" ? (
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
        ) : (
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="resume-import-text">粘贴简历正文</FieldLabel>
            <Textarea
              id="resume-import-text"
              value={pastedText}
              disabled={busy}
              aria-invalid={!!error}
              aria-describedby={error ? "resume-import-text-error" : undefined}
              onChange={(event) => {
                setPastedText(event.target.value);
                setError("");
              }}
              placeholder="支持直接粘贴旧简历纯文本或 Markdown 内容，系统将自动拆分为独立可编辑模块"
              className="min-h-40"
            />
            {error && <FieldError id="resume-import-text-error">{error}</FieldError>}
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

  if (onCancelInline) return form;
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <input
        hidden
        type="file"
        accept=".pdf,application/pdf"
        aria-label="选择本机 PDF"
        ref={picker}
        onChange={(event) => {
          const selected = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (selected) void readFile(selected, true);
        }}
      />
      <ButtonGroup aria-label="导入已有简历" className="max-[820px]:w-full">
        <Button
          variant="outline"
          size="lg"
          className="min-h-10 min-w-26 max-[820px]:min-h-11 max-[820px]:flex-1"
          disabled={disabled || busy || opening}
          onClick={() => picker.current?.click()}
          aria-live="polite"
          title="在本机识别文字版 PDF 并新建草稿"
        >
          {busy || opening ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <FileUp data-icon="inline-start" />
          )}
          {busy ? "正在识别…" : opening ? "正在打开…" : "导入 PDF"}
        </Button>
        <DialogTrigger asChild>
          <Button
            aria-label="导入简历"
            title="导入 Word、文本或核对 PDF"
            variant="outline"
            size="icon-lg"
            className="size-10 max-[820px]:size-11"
            disabled={disabled || busy || opening}
          >
            <ChevronDown />
          </Button>
        </DialogTrigger>
      </ButtonGroup>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{parsed ? "核对导入内容" : "导入简历"}</DialogTitle>
          <DialogDescription>{importDisclosure}</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
