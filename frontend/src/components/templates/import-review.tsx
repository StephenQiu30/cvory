"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useScreenLayout } from "@/components/layout/use-screen-layout";
import { PaperFrame, PaperViewport } from "@/components/preview/paper-frame";
import { PaperPreview } from "@/components/preview/paper-preview";
import { NameInput, FieldSelect } from "@/components/shared/form-controls";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { SelectItem } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { draftErrorMessage } from "@/lib/storage/draft-error";
import type { ImportCandidate } from "@/lib/storage/read-import";
import { reviewImportedResume, summarizeResumeContent } from "@/lib/storage/resume-import";
import { TemplateSelect } from "./template-select";
import type { ResumeImport } from "./use-resume-import";

export const reviewDescription = "核对后新建独立本机稿，不会覆盖已有简历。";

export function ImportReview({
  importer,
  parsed,
  disabled,
  onBack,
}: {
  importer: ResumeImport;
  parsed: ImportCandidate;
  disabled?: boolean;
  onBack?: () => void;
}) {
  const mobile = useScreenLayout() === "mobile";
  const { raw, review, format, suggestedTitle, markdown } = parsed;
  const [title, setTitle] = useState(suggestedTitle);
  const [template, setTemplate] = useState(importer.defaultTemplate);
  const [pending, setPending] = useState(review.pending);
  const [destination, setDestination] = useState("separate");
  const { candidate, error } = useMemo(() => {
    try {
      const { content: assigned } = review.pending
        ? reviewImportedResume(markdown ?? raw, format, { text: pending, target: destination })
        : review;
      // Reassign only the unmatched paragraphs. Word photos live outside the extracted text.
      const content = { ...assigned, basics: review.content.basics };
      return { candidate: { content, summary: summarizeResumeContent(content) } };
    } catch (cause) {
      return { error: draftErrorMessage(cause, "无法识别，请检查原文。") };
    }
  }, [raw, format, markdown, review, pending, destination]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (candidate && !disabled)
      importer.create(template, (title.trim() || suggestedTitle).slice(0, 120), candidate.content);
  }

  const details = (
    <FieldGroup className="min-w-0 gap-4 overflow-y-auto overscroll-contain p-1">
      {parsed.notice && <FieldDescription role="status">{parsed.notice}</FieldDescription>}
      {candidate && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <strong className="truncate">{candidate.summary.fullName || "未识别姓名"}</strong>
          <span className="text-muted-foreground">
            {candidate.summary.sectionCount} 个章节 · {candidate.summary.itemCount} 条经历
          </span>
        </div>
      )}
      {review.pending && (
        <>
          <Field data-invalid={!candidate}>
            <FieldLabel htmlFor="resume-unassigned">待归类原文</FieldLabel>
            <Textarea
              value={pending}
              onChange={(event) => setPending(event.target.value)}
              id="resume-unassigned"
              aria-invalid={!candidate}
              aria-describedby={!candidate ? "empty-import" : undefined}
              className="max-h-40 min-h-20"
            />
            {error && <FieldError id="empty-import">{error}</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor="resume-destination">加入到</FieldLabel>
            <FieldSelect value={destination} onValueChange={setDestination} id="resume-destination">
              <SelectItem value="separate">独立章节 · 补充信息</SelectItem>
              {review.destinations.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.title}
                </SelectItem>
              ))}
            </FieldSelect>
          </Field>
        </>
      )}
      <NameInput
        id="resume-import-title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="例如，导入的简历"
      />
      <Field>
        <FieldLabel htmlFor="resume-import-template">套用模板</FieldLabel>
        <TemplateSelect id="resume-import-template" value={template} onValueChange={setTemplate} />
      </Field>
      <details className="text-sm">
        <summary className="cursor-pointer">核对提取原文</summary>
        <div
          className="max-h-40 overflow-y-auto py-2 wrap-anywhere whitespace-pre-wrap"
          tabIndex={0}
        >
          {raw}
        </div>
      </details>
    </FieldGroup>
  );
  const preview = candidate && (
    <PaperViewport aria-label="导入排版预览" className="bg-muted max-h-[60dvh] rounded-lg">
      <PaperFrame>
        <PaperPreview
          templateId={template}
          content={candidate.content}
          fullPage={!mobile}
          linkProfiles={false}
        />
      </PaperFrame>
    </PaperViewport>
  );

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-col gap-4">
      {mobile ? (
        <Tabs defaultValue="details" className="h-[60dvh] min-h-0">
          <TabsList aria-label="导入核对视图" className="min-h-13 w-full">
            <TabsTrigger value="details">核对内容</TabsTrigger>
            <TabsTrigger value="preview" disabled={!candidate}>
              排版预览
            </TabsTrigger>
          </TabsList>
          <TabsContent value="details" className="flex min-h-0 flex-col">
            {details}
          </TabsContent>
          <TabsContent value="preview" className="flex min-h-0 flex-col">
            {preview}
          </TabsContent>
        </Tabs>
      ) : (
        <div className="grid max-h-[60dvh] min-h-0 grid-cols-2 gap-5">
          {details}
          {preview}
        </div>
      )}
      <div className="flex items-center justify-end gap-2">
        <Button
          variant="outline"
          type="button"
          className="max-[821px]:min-h-11"
          disabled={importer.opening}
          onClick={() => {
            onBack?.();
            importer.cancel();
          }}
        >
          {onBack ? "重新选择" : "返回"}
        </Button>
        <PendingButton
          type="submit"
          className="max-[821px]:min-h-11"
          disabled={disabled || !candidate}
          busy={importer.opening}
        >
          {importer.opening ? "正在打开…" : "创建并编辑"}
        </PendingButton>
      </div>
    </form>
  );
}
