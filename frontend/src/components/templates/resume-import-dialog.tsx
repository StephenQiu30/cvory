"use client";

import { FileUp } from "lucide-react";
import { isAxiosError } from "axios";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { importResumeContentApiResumesImportPost } from "@/api/resumes";
import { Badge } from "@/components/ui/badge";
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
import type { ResumeContent, SupportedTemplateId } from "@/lib/contract/contract";
import { createLocalDraft } from "@/lib/storage/local-drafts";
import { parseImportedResume, summarizeResumeContent } from "@/lib/storage/resume-import";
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
  readonly content: ResumeContent;
  readonly suggestedTitle: string;
}

export function ResumeImportDialog({
  disabled,
  prominent = false,
  template = "classic-single",
  onCancelInline,
}: {
  disabled: boolean;
  prominent?: boolean;
  template?: SupportedTemplateId;
  onCancelInline?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sourceMode, setSourceMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [parsed, setParsed] = useState<ParsedDraftCandidate | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [templateId, setTemplateId] = useState<SupportedTemplateId>("classic-single");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const summary = useMemo(() => (parsed ? summarizeResumeContent(parsed.content) : null), [parsed]);

  function resetState() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setSourceMode("file");
    setFile(null);
    setPastedText("");
    setParsed(null);
    setDraftTitle("");
    setTemplateId("classic-single");
    setError("");
  }

  function changeOpen(next: boolean) {
    if (!next) resetState();
    else setTemplateId(template);
    setOpen(next);
  }

  async function parseSource(event: FormEvent) {
    event.preventDefault();
    if (sourceMode === "text") {
      if (!pastedText.trim()) {
        setError("请粘贴简历正文或 Markdown 内容。");
        return;
      }
      setError("");
      try {
        const format = /^\s*#/m.test(pastedText) ? "md" : "txt";
        const content = parseImportedResume(pastedText, format);
        const suggestedTitle = content.basics.full_name.trim()
          ? `${content.basics.full_name.trim()}的简历`
          : "导入的简历";
        setParsed({ content, suggestedTitle });
        setDraftTitle(suggestedTitle);
      } catch (cause) {
        setError(importError(cause));
      }
      return;
    }

    if (!file || request.current || validateFile(file)) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setBusy(true);
    try {
      // The generated multipart signature represents OpenAPI binary fields as strings.
      const { text, format } = await importResumeContentApiResumesImportPost(
        { file },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      const content = parseImportedResume(text, format);
      const suggestedTitle =
        file.name
          .replace(/\.[^.]+$/, "")
          .trim()
          .slice(0, 120) || "导入的简历";
      setParsed({ content, suggestedTitle });
      setDraftTitle(suggestedTitle);
    } catch (cause) {
      if (!controller.signal.aborted) setError(importError(cause));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  function commitParsedDraft(event: FormEvent) {
    event.preventDefault();
    if (!parsed) return;
    try {
      const title = (draftTitle.trim() || parsed.suggestedTitle).slice(0, 120);
      const draft = createLocalDraft(templateId, title, parsed.content);
      changeOpen(false);
      router.push(`/resume/${draft.id}`);
    } catch (cause) {
      setError(importError(cause));
    }
  }

  const importDisclosure = "提取正文后可先确认识别结构与模板，草稿保存在本机。";

  const previewActions = (
    <>
      <Button
        variant="outline"
        type="button"
        onClick={() => {
          setParsed(null);
          setError("");
        }}
      >
        重新选择
      </Button>
      <Button type="submit">创建并编辑</Button>
    </>
  );

  const previewStep = parsed && summary && (
    <form onSubmit={commitParsedDraft}>
      <FieldGroup>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">已识别结构：</span>
          {summary.fullName && <Badge variant="outline">{summary.fullName}</Badge>}
          {summary.contactCount > 0 && (
            <Badge variant="outline">{summary.contactCount} 项联系方式</Badge>
          )}
          <Badge variant="secondary">{summary.sectionCount} 个模块</Badge>
          <Badge variant="secondary">{summary.itemCount} 条经历</Badge>
        </div>
        {summary.sectionTitles.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {summary.sectionTitles.map((sectionTitle) => (
              <Badge key={sectionTitle} variant="secondary">
                {sectionTitle}
              </Badge>
            ))}
          </div>
        )}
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
        {error && <FieldError>{error}</FieldError>}
        {onCancelInline ? (
          <div className="flex items-center justify-end gap-2">{previewActions}</div>
        ) : (
          <DialogFooter>{previewActions}</DialogFooter>
        )}
      </FieldGroup>
    </form>
  );

  const actions = (
    <>
      <Button
        variant="outline"
        type="button"
        onClick={() => {
          changeOpen(false);
          onCancelInline?.();
        }}
      >
        取消
      </Button>

      <Button
        disabled={
          busy || (sourceMode === "file" ? !file || !!validateFile(file) : !pastedText.trim())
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
            type="single"
            size="sm"
            variant="outline"
            value={sourceMode}
            onValueChange={(value) => {
              if (value === "file" || value === "text") {
                setSourceMode(value);
                setError("");
              }
            }}
          >
            <ToggleGroupItem value="file">上传文件</ToggleGroupItem>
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
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={prominent ? "outline" : "ghost"}
          size={prominent ? "lg" : "sm"}
          disabled={disabled}
        >
          <FileUp data-icon="inline-start" />
          导入简历
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{parsed ? "确认导入结构" : "导入简历"}</DialogTitle>
          <DialogDescription>{importDisclosure}</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
