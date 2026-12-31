"use client";

import { Text } from "@/components/ui/typeset";
import {
  ArrowLeft,
  ArrowRight,
  FilePlus2,
  FilePenLine,
  FileText,
  PanelsTopLeft,
  ListChecks,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useScreenLayout } from "@/components/layout/use-screen-layout";
import { PaperReader } from "@/components/preview/paper-viewer";
import { Scroller } from "@/components/ui/scroller";
import { Badge } from "@/components/ui/badge";
import { Item, ItemMedia, ItemTitle, ItemDescription, ItemContent } from "@/components/ui/item";
import { NameInput, FieldSelect } from "@/components/shared/form-controls";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { StatusAlert } from "@/components/shared/feedback";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { SelectItem } from "@/components/ui/select";
import { ViewTabs, ViewTab } from "@/components/shared/view-switcher";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tabs, TabsContent } from "@/components/ui/tabs";

import { Textarea } from "@/components/ui/textarea";
import { draftErrorMessage } from "@/lib/storage/draft-error";
import type { ImportCandidate } from "@/lib/storage/read-import";
import { reviewImportedResume, summarizeResumeContent } from "@/lib/storage/resume-import";
import { TemplateSelect } from "./template-select";
import type { ResumeImport } from "./use-resume-import";
import type { ResumeContent, StyleOverrides } from "@/lib/contract/contract";

export const reviewDescription = "将新建一份本机简历。";

export function ImportReview({
  importer,
  parsed,
  disabled,
  onBack,
  replacement,
}: {
  importer: ResumeImport;
  parsed: ImportCandidate;
  disabled?: boolean;
  onBack?: () => void;
  replacement?: {
    style: StyleOverrides;
    onApply: (content: ResumeContent) => void;
  };
}) {
  const mobile = useScreenLayout() === "mobile";
  const { raw, review, format, suggestedTitle, markdown } = parsed;
  const [mode, setMode] = useState("new");
  const replacing = replacement && mode === "replace";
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
      const content = {
        ...assigned,
        basics: review.content.basics,
        ...(replacing && { style_overrides: replacement.style }),
      };
      return { candidate: { content, summary: summarizeResumeContent(content) } };
    } catch (cause) {
      return { error: draftErrorMessage(cause, "无法识别，请检查原文。") };
    }
  }, [raw, format, markdown, review, pending, destination, replacing, replacement]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!candidate || (disabled && replacing)) return;
    if (replacing) replacement.onApply(candidate.content);
    else
      importer.create(template, (title.trim() || suggestedTitle).slice(0, 120), candidate.content);
  }

  const details = (
    <Scroller
      size={14}
      className="relative min-h-0 min-w-0 flex-1 overscroll-contain p-1"
      aria-label="导入设置"
      role="region"
      tabIndex={0}
    >
      <FieldGroup className="min-w-0 gap-4">
        {candidate && (
          <Item variant="muted" className="flex-nowrap">
            <ItemMedia variant="icon">
              <FileText />
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle className="max-w-full">
                <Text as="span" className="truncate">
                  {candidate.summary.fullName || "未识别姓名"}
                </Text>
              </ItemTitle>
              <ItemDescription>
                {candidate.summary.sectionCount} 个章节 · {candidate.summary.itemCount} 条经历
              </ItemDescription>
            </ItemContent>
            <Badge variant="outline">{format.toUpperCase()}</Badge>
          </Item>
        )}
        {replacement && (
          <Field>
            <FieldLabel id="import-mode">导入到</FieldLabel>
            <ToggleGroup
              spacing={1}
              aria-labelledby="import-mode"
              type="single"
              className="w-full"
              value={mode}
              onValueChange={(value) => {
                if (value) setMode(value);
              }}
              disabled={importer.opening}
            >
              <ToggleGroupItem value="new" className="mobile-control flex-1">
                <FilePlus2 data-icon="inline-start" />
                另存新稿
              </ToggleGroupItem>
              <ToggleGroupItem
                value="replace"
                className="mobile-control flex-1"
                disabled={disabled}
              >
                <FilePenLine data-icon="inline-start" />
                替换当前稿
              </ToggleGroupItem>
            </ToggleGroup>
            {!replacing && <FieldDescription>{reviewDescription}</FieldDescription>}
          </Field>
        )}
        {parsed.notice && <FieldDescription role="status">{parsed.notice}</FieldDescription>}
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
              <FieldSelect
                value={destination}
                onValueChange={setDestination}
                id="resume-destination"
              >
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
        {replacing ? (
          <StatusAlert
            title="替换当前稿内容"
            description="替换资料、头像和章节，保留稿名与版式。原稿将覆盖上一次本机自动备份。"
          />
        ) : (
          <>
            <NameInput
              id="resume-import-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="例如，导入的简历"
            />
            <Field>
              <FieldLabel htmlFor="resume-import-template">套用模板</FieldLabel>
              <TemplateSelect
                id="resume-import-template"
                value={template}
                onValueChange={setTemplate}
              />
            </Field>
          </>
        )}
      </FieldGroup>
    </Scroller>
  );
  const views = (
    <Tabs
      key={mobile ? "mobile" : "desktop"}
      defaultValue={mobile ? "details" : "preview"}
      className="min-h-0 min-w-0 flex-1 overflow-hidden"
    >
      <ViewTabs aria-label="导入核对视图">
        {mobile && (
          <ViewTab value="details">
            <ListChecks className="max-[400px]:hidden" />
            核对内容
          </ViewTab>
        )}
        <ViewTab value="preview">
          <PanelsTopLeft className="max-[400px]:hidden" />
          排版预览
        </ViewTab>
        <ViewTab value="source">
          <FileText className="max-[400px]:hidden" />
          提取原文
        </ViewTab>
      </ViewTabs>
      {mobile && (
        <TabsContent value="details" className="flex min-h-0 flex-col overflow-hidden">
          {details}
        </TabsContent>
      )}
      <TabsContent value="preview" className="flex min-h-0 flex-col gap-2 overflow-hidden">
        {candidate ? (
          <PaperReader
            title="导入排版预览"
            templateId={replacing ? importer.defaultTemplate : template}
            content={candidate.content}
          />
        ) : (
          <StatusAlert title="暂时无法预览" description={error} />
        )}
      </TabsContent>
      <TabsContent value="source" className="flex min-h-0 flex-col overflow-hidden">
        <Scroller
          size={14}
          tabIndex={0}
          role="region"
          aria-label="提取原文"
          className="min-h-0 flex-1 overscroll-contain p-3"
        >
          <Text preserve className="leading-relaxed">
            {raw}
          </Text>
        </Scroller>
      </TabsContent>
    </Tabs>
  );
  return (
    <form onSubmit={submit} className="flex min-h-0 min-w-0 flex-col gap-4">
      <div className="flex h-[min(68dvh,44rem)] min-h-0 min-w-0 gap-6 overflow-hidden min-[821px]:grid min-[821px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] min-[821px]:grid-rows-[minmax(0,1fr)]">
        {!mobile && details}
        {views}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-2">
        <Button
          variant="ghost"
          type="button"
          className="mobile-control"
          disabled={importer.opening}
          onClick={() => {
            onBack?.();
            importer.cancel();
          }}
        >
          <ArrowLeft data-icon="inline-start" />
          {onBack ? "重新选择" : "返回"}
        </Button>
        <PendingButton
          type="submit"
          className="mobile-control"
          disabled={(disabled && replacing) || !candidate}
          busy={importer.opening}
        >
          {importer.opening ? "正在打开…" : replacing ? "替换当前稿内容" : "创建并编辑"}
          {!importer.opening && !replacing && <ArrowRight data-icon="inline-end" />}
        </PendingButton>
      </div>
    </form>
  );
}
