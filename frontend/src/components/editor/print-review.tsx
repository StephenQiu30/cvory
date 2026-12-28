"use client";

import AnimatedContent from "@/components/react-bits/AnimatedContent";
import { SectionHeading } from "@/components/layout/headings";
import { PaperFrame } from "@/components/preview/paper-frame";
import { EmptyState } from "@/components/shared/feedback";
import { BasicLayout } from "@/components/layout/basic-layout";
import { useState } from "react";
import { useScreenLayout } from "@/components/layout/use-screen-layout";
import { DialogPanel } from "@/components/shared/dialogs";
import { Dialog, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  ChevronRight,
  FileText,
  Minimize2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { downloadStem, suggestedDownloadName } from "@/lib/storage/download-name";
import {
  ExportFormatPicker,
  ResumeExportButton,
  type ExportFormat,
} from "@/components/export/resume-export-button";
import { PaperPreview } from "@/components/preview/paper-preview";
import {
  hasVisibleResumeContent,
  isRichTextOnlySection,
  type LocalResumeDocument,
} from "@/lib/contract/contract";
import {
  nextSection,
  proofread,
  publicSectionCount,
  startSelection,
  type Selection,
} from "@/lib/storage/authoring";
import { getTemplatePreset } from "@/lib/templates/presets";
import {
  PaperNavigation,
  usePaperPages,
  type PagePosition,
} from "@/components/preview/paper-navigation";

export function ReviewHeader({
  title,
  doc,
  onClose,
  children,
}: {
  title: string;
  doc: LocalResumeDocument;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        title="返回编辑器"
        aria-label="返回编辑器"
        onClick={onClose}
      >
        <ArrowLeft />
      </Button>
      <h1 className="shrink-0 text-lg font-semibold">{title}</h1>
      {doc.title !== "未命名简历" && (
        <span className="text-muted-foreground hidden min-w-0 truncate text-sm min-[821px]:block">
          {doc.title}
        </span>
      )}
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </>
  );
}

export function PrintReview({
  position,
  doc,
  onClose,
  onFix,
  onTrial,
  format,
  setFormat,
  fileName,
  setFileName,
}: {
  doc: LocalResumeDocument;
  position: PagePosition;
  fileName?: string;
  setFileName: (name?: string) => void;
  format: ExportFormat;
  setFormat: (format: ExportFormat) => void;
  onClose: () => void;
  onFix: (s: Selection) => void;
  onTrial: () => void;
}) {
  const [generating, setGenerating] = useState(false);
  const mobile = useScreenLayout() === "mobile";
  const { viewport, metrics, setMetrics, navigation } = usePaperPages(true, position);
  const issues = proofread(doc.content);
  const blocked = issues.some((i) => i.blocking);
  const pages = metrics?.pageCount ?? 1;
  const ready = hasVisibleResumeContent(doc.content);
  const suggestion = suggestedDownloadName(doc);
  const extension = format === "png" && pages > 1 ? "zip" : format;
  const downloadStatus = generating ? "正在生成文件，离开校对页会取消下载" : "下载不会开启公开分享";
  const toolbar = (
    <ReviewHeader title="投递前校对" doc={doc} onClose={onClose}>
      {ready && !mobile && pages > 1 && <PaperNavigation {...navigation} />}
      <Button variant="outline" className="max-[821px]:min-h-11" onClick={onClose}>
        {generating ? "取消下载并返回" : "返回修改"}
      </Button>
    </ReviewHeader>
  );
  if (!ready) {
    const first = nextSection(doc.content, "basics");
    return (
      <BasicLayout mode="editor" toolbar={toolbar} contentClassName="overflow-y-auto">
        <EmptyState
          icon={FileText}
          title="还没有可导出的内容"
          description="版式示例和隐藏内容不会导出。"
        >
          <Button className="max-[821px]:min-h-11" onClick={() => onFix(startSelection)}>
            填写基本信息
          </Button>
          {first && (
            <Button
              variant="outline"
              className="max-w-full min-w-0 max-[821px]:min-h-11"
              onClick={() =>
                onFix({
                  sectionId: first.id,
                  field: isRichTextOnlySection(first.type) ? "body" : "title",
                })
              }
            >
              <span className="truncate">填写{first.title}</span>
            </Button>
          )}
        </EmptyState>
      </BasicLayout>
    );
  }
  const checklist = (
    <>
      <div>
        {mobile ? (
          <DialogHeader>
            <DialogTitle>校对清单</DialogTitle>
          </DialogHeader>
        ) : (
          <SectionHeading>校对清单</SectionHeading>
        )}
        <p className="text-muted-foreground mt-2 text-sm">
          A4 · {metrics?.estimated ? "预计" : ""}
          {pages} 页 · {getTemplatePreset(doc.template_id).name}
        </p>
      </div>
      <div className="flex flex-col gap-3 text-sm">
        {!issues.length && (
          <span className="flex items-center gap-2">
            <CircleCheck className="size-4 shrink-0" aria-hidden />
            未发现日期或邮箱格式问题
          </span>
        )}
        {issues.map((issue) => (
          <Button
            key={JSON.stringify(issue)}
            variant={issue.blocking ? "destructive" : "secondary"}
            className="dark:text-foreground h-auto min-h-11 w-full justify-start"
            onClick={() => onFix(issue)}
          >
            <CircleAlert data-icon="inline-start" />
            <span className="text-left whitespace-normal">{issue.message}</span>
            <ChevronRight data-icon="inline-end" className="ml-auto" />
          </Button>
        ))}
        <span className="flex items-center gap-2">
          <CircleCheck className="size-4 shrink-0" aria-hidden />
          仅导出 {publicSectionCount(doc.content)} 个有内容的可见章节
        </span>
        {pages > 1 && (
          <Button
            variant="outline"
            className="justify-start max-[821px]:min-h-11"
            onClick={onTrial}
          >
            <Minimize2 data-icon="inline-start" />共 {pages} 页，试试排成一页
            <ChevronRight className="ml-auto" data-icon="inline-end" />
          </Button>
        )}
      </div>
    </>
  );
  return (
    <BasicLayout
      mode="editor"
      toolbar={toolbar}
      notice={
        mobile && (
          <div className="flex shrink-0 items-center justify-between gap-2 px-3">
            <PaperNavigation {...navigation} />
            <Dialog>
              <DialogTrigger asChild>
                <Button
                  variant={blocked ? "destructive" : "ghost"}
                  className="min-h-11"
                  aria-label={issues.length ? "查看问题" : "查看清单"}
                >
                  {issues.length
                    ? (blocked ? "请先修正" : "建议检查") + " " + issues.length + " 处"
                    : "查看清单"}
                  <ChevronRight data-icon="inline-end" />
                </Button>
              </DialogTrigger>
              <DialogPanel aria-describedby={undefined}>{checklist}</DialogPanel>
            </Dialog>
          </div>
        )
      }
      contentClassName="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] overflow-hidden min-[540px]:max-[821px]:landscape:grid-cols-[minmax(0,1fr)_minmax(17rem,46%)] min-[540px]:max-[821px]:landscape:grid-rows-[minmax(0,1fr)] min-[821px]:grid-cols-[minmax(0,1fr)_clamp(21rem,30vw,28rem)] min-[821px]:grid-rows-[minmax(0,1fr)]"
    >
      <div
        ref={viewport}
        role="region"
        aria-label="导出纸面"
        tabIndex={0}
        className="bg-muted/45 min-h-0 overflow-auto overscroll-contain px-5 py-2 min-[821px]:p-6"
      >
        <PaperFrame className="mx-auto max-w-[210mm]">
          <PaperPreview
            templateId={doc.template_id}
            content={doc.content}
            onPageMetricsChange={setMetrics}
            linkProfiles={false}
          />
        </PaperFrame>
      </div>
      <AnimatedContent
        trigger="mount"
        duration={0.2}
        distance={5}
        initialOpacity={0.65}
        className="flex min-h-0 flex-col overflow-y-auto"
      >
        {!mobile && (
          <div
            role="region"
            aria-label="校对清单"
            className="flex shrink-0 flex-col gap-6 p-8 [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:p-3"
          >
            {checklist}
          </div>
        )}
        <div className="bg-background mt-auto flex shrink-0 flex-col gap-2 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] min-[821px]:gap-4 min-[821px]:px-8 min-[821px]:pb-8 [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:p-3">
          <Field
            orientation="horizontal"
            className="grid min-w-0 grid-cols-[max-content_minmax(0,1fr)] min-[540px]:max-[700px]:landscape:grid-cols-1"
          >
            <FieldLabel htmlFor="download-name" className="min-w-max whitespace-nowrap">
              文件名
            </FieldLabel>
            <InputGroup className="min-w-0 has-disabled:opacity-100 max-[821px]:min-h-11">
              <InputGroupInput
                id="download-name"
                className="disabled:text-foreground/75 disabled:opacity-100"
                autoComplete="off"
                spellCheck={false}
                maxLength={120}
                disabled={generating}
                value={fileName ?? suggestion}
                placeholder={suggestion}
                title={fileName || suggestion}
                aria-describedby="download-extension"
                onChange={(e) => {
                  setFileName(e.target.value);
                }}
                onBlur={() => setFileName(downloadStem(fileName ?? "") || undefined)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
                }}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText id="download-extension" className="text-foreground/75">
                  .{extension}
                </InputGroupText>
              </InputGroupAddon>
            </InputGroup>
          </Field>
          <div className="flex flex-col gap-2">
            <h3 className="hidden text-sm font-semibold min-[821px]:block [@media(max-height:520px)]:hidden">
              导出格式
            </h3>
            <ExportFormatPicker
              value={format}
              disabled={generating}
              onValueChange={(next) => {
                setFormat(next);
              }}
            />
          </div>
          <ResumeExportButton
            snapshot={doc}
            fileName={fileName}
            format={format}
            disabled={blocked || !metrics}
            onGenerating={setGenerating}
          />
          <p role="status" className="text-muted-foreground text-center text-xs">
            {downloadStatus}
          </p>
        </div>
      </AnimatedContent>
    </BasicLayout>
  );
}
