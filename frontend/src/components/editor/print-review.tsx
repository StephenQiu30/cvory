"use client";
import { useRef, useState } from "react";
import { ArrowLeft, CircleAlert, CircleCheck, ChevronRight, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ResumeExportButton, type ExportFormat } from "@/components/export/resume-export-button";
import { PaperPreview } from "@/components/preview/paper-preview";
import { hasVisibleResumeContent, type LocalResumeDocument } from "@/lib/contract/contract";
import { proofread, publicSectionCount, type Selection } from "@/lib/storage/authoring";
import { getTemplatePreset } from "@/lib/templates/presets";
import type { PaperPageMetrics } from "@/lib/templates/smart-one-page";
import { cn } from "@/lib/utils";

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
    <header className="flex h-14 shrink-0 items-center gap-2 px-3 min-[821px]:h-16 min-[821px]:gap-4 min-[821px]:px-5">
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
      <span className="text-muted-foreground hidden min-w-0 truncate text-sm min-[821px]:block">
        {doc.title}
      </span>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </header>
  );
}

export function PrintReview({
  doc,
  onClose,
  onFix,
  onTrial,
  format,
  setFormat,
}: {
  doc: LocalResumeDocument;
  format: ExportFormat;
  setFormat: (format: ExportFormat) => void;
  onClose: () => void;
  onFix: (s: Selection) => void;
  onTrial: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<PaperPageMetrics>();
  const summary = useRef<HTMLDivElement>(null);
  const issues = proofread(doc.content);
  const blocked = issues.some((i) => i.blocking);
  const pages = metrics?.pageCount ?? 1;
  const ready = hasVisibleResumeContent(doc.content);
  return (
    <>
      <ReviewHeader title="投递前校对" doc={doc} onClose={onClose}>
        <Button variant="outline" onClick={onClose}>
          返回修改
        </Button>
      </ReviewHeader>
      {(issues.length > 0 || pages > 1) && (
        <div className="flex items-center justify-between gap-2 px-4 pb-2 min-[821px]:hidden">
          <span className="text-sm" role="status">
            {issues.length
              ? `${blocked ? "请先修正" : "建议检查"} ${issues.length} 处`
              : `A4 · ${metrics?.estimated ? "预计" : ""}${pages} 页`}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              summary.current?.scrollIntoView({ block: "start" });
              summary.current?.focus({ preventScroll: true });
            }}
          >
            {issues.length ? "查看问题" : "查看清单"}
            <ChevronRight data-icon="inline-end" />
          </Button>
        </div>
      )}
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-y-auto min-[821px]:grid min-[821px]:grid-cols-[minmax(0,1fr)_clamp(21rem,30vw,28rem)] min-[821px]:grid-rows-[minmax(0,1fr)_auto] min-[821px]:overflow-hidden"
      >
        <section
          aria-label="导出纸面"
          tabIndex={0}
          className="bg-muted row-span-2 min-h-0 p-4 min-[821px]:overflow-auto min-[821px]:p-8"
        >
          {ready ? (
            <div className="mx-auto max-w-[210mm] shadow-sm">
              <PaperPreview
                templateId={doc.template_id}
                content={doc.content}
                onPageMetricsChange={setMetrics}
                linkProfiles={false}
              />
            </div>
          ) : (
            <div className="mx-auto grid max-w-sm place-items-center bg-white p-12 text-sm text-black">
              暂无可导出的内容
            </div>
          )}
        </section>
        <div
          ref={summary}
          role="region"
          tabIndex={-1}
          aria-label="校对清单"
          className="flex min-h-0 flex-col gap-6 px-5 py-6 min-[821px]:overflow-auto min-[821px]:p-8"
        >
          <div>
            <h2 className="text-lg font-semibold wrap-anywhere">{doc.title}</h2>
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
                className="dark:text-foreground h-auto min-h-10 w-full justify-start"
                onClick={() => onFix(issue)}
              >
                <CircleAlert data-icon="inline-start" />
                <span className="text-left whitespace-normal">{issue.message}</span>
                <ChevronRight data-icon="inline-end" className="ml-auto" />
              </Button>
            ))}
            {ready && (
              <span className="flex items-center gap-2">
                <CircleCheck className="size-4 shrink-0" aria-hidden />
                仅导出 {publicSectionCount(doc.content)} 个有内容的可见章节
              </span>
            )}
            {pages > 1 && (
              <Button variant="outline" className="justify-start" onClick={onTrial}>
                <Minimize2 data-icon="inline-start" />共 {pages} 页，试试排成一页
                <ChevronRight className="ml-auto" data-icon="inline-end" />
              </Button>
            )}
          </div>
        </div>
        <div
          className={cn(
            "bg-background sticky bottom-0 flex flex-col gap-2 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] min-[821px]:static min-[821px]:gap-4 min-[821px]:px-8 min-[821px]:pb-8 [@media(max-height:480px)]:static"
          )}
        >
          <div className="flex flex-col gap-2">
            <h3 className="hidden text-sm font-semibold min-[821px]:block">导出格式</h3>
            <ToggleGroup
              className="w-full"
              type="single"
              aria-label="导出格式"
              disabled={generating}
              variant="outline"
              value={format}
              onValueChange={(v) => {
                if (v === "pdf" || v === "docx" || v === "png") {
                  setFormat(v);
                  setGenerated(null);
                  setError(null);
                }
              }}
            >
              <ToggleGroupItem value="pdf" className="min-h-11 flex-1">
                PDF
              </ToggleGroupItem>
              <ToggleGroupItem value="docx" className="min-h-11 flex-1">
                Word
              </ToggleGroupItem>
              <ToggleGroupItem value="png" className="min-h-11 flex-1">
                PNG
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="text-muted-foreground text-sm max-[820px]:text-center max-[820px]:text-xs [@media(max-height:480px)]:hidden">
              {format === "png"
                ? "每页一张图片，多页打包为 ZIP。"
                : format === "docx"
                  ? "可继续编辑，分页可能随字体和阅读器变化。"
                  : "保留纸面布局，适合投递。"}
            </p>
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <ResumeExportButton
            snapshot={doc}
            format={format}
            disabled={blocked || !metrics}
            onError={setError}
            onGenerated={setGenerated}
            onGenerating={setGenerating}
          />
          <p role="status" className="text-muted-foreground text-center text-xs">
            {generated ? `已生成 ${generated}，请在浏览器下载列表中查看` : "下载不会开启公开分享"}
          </p>
        </div>
      </main>
    </>
  );
}
