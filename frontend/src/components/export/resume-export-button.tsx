"use client";

import { resumeJsonBackupSchema, type LocalResumeDocument } from "@/lib/contract/contract";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import {
  exportSnapshotDocxApiExportDocxPost,
  exportSnapshotPdfApiExportPdfPost,
  exportSnapshotPngApiExportPngPost,
} from "@/api/openApiExport";
import { Button } from "@/components/ui/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/ui/button-group";
import { Spinner } from "@/components/ui/spinner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { downloadStem, suggestedDownloadName } from "@/lib/storage/download-name";
import { getExportErrorMessage } from "@/lib/request";

const formats = [
  {
    extension: "pdf",
    name: "PDF 文档",
    download: exportSnapshotPdfApiExportPdfPost,
  },
  {
    extension: "docx",
    name: "Word 文档",
    download: exportSnapshotDocxApiExportDocxPost,
  },
  {
    extension: "png",
    name: "PNG 图片",
    download: exportSnapshotPngApiExportPngPost,
  },
] as const;

export type ExportFormat = (typeof formats)[number]["extension"];

type ExportSnapshot = Pick<
  LocalResumeDocument,
  "title" | "contract_version" | "template_id" | "content"
>;

interface ResumeExportButtonProps {
  snapshot: ExportSnapshot;
  fileName?: string;
  beforeExport?: () => boolean;
  onGenerated?: (extension: string | null) => void;
  onGenerating?: (busy: boolean) => void;
  onError: (error: string | null) => void;
  size?: "default" | "sm";
  className?: string;
  compact?: boolean;
  format?: ExportFormat;
  disabled?: boolean;
}

export function ResumeExportButton({
  snapshot,
  fileName,
  beforeExport,
  onGenerated,
  onGenerating,
  onError,
  size = "default",
  className,
  compact = false,
  format,
  disabled,
}: ResumeExportButtonProps) {
  const current = useRef<{
    controller: AbortController;
    snapshot: ExportSnapshot;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(
    () => () => {
      current.current?.controller.abort();
      current.current = null;
    },
    []
  );
  useLayoutEffect(() => {
    const pending = current.current;
    if (!pending) return;
    const previous = pending.snapshot;
    if (
      snapshot.title !== previous.title ||
      snapshot.template_id !== previous.template_id ||
      (snapshot.content !== previous.content &&
        JSON.stringify(snapshot.content) !== JSON.stringify(previous.content))
    )
      pending.controller.abort();
  }, [snapshot]);
  const report = useRef(onError);
  useLayoutEffect(() => {
    report.current = onError;
  }, [onError]);

  async function download(format: (typeof formats)[number]) {
    if (current.current || beforeExport?.() === false) return;
    const controller = new AbortController();
    current.current = { controller, snapshot };
    setBusy(true);
    onGenerating?.(true);
    onGenerated?.(null);
    onError(null);
    try {
      const blob = await format.download(resumeJsonBackupSchema.parse(snapshot), {
        responseType: "blob",
        signal: controller.signal,
        timeout: 120_000,
      });
      if (controller.signal.aborted) return;
      if (!(blob instanceof Blob) || !blob.size) throw new Error("导出文件为空");
      const extension = blob.type.split(";")[0] === "application/zip" ? "zip" : format.extension;
      const title = downloadStem(fileName ?? "") || suggestedDownloadName(snapshot);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${title}.${extension}`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      onGenerated?.(extension === "docx" ? "Word" : extension.toUpperCase());
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      if (!controller.signal.aborted) onError(getExportErrorMessage(error));
    } finally {
      if (controller.signal.aborted && current.current)
        report.current("稿件已更新，请重新校对后下载。");
      current.current = null;
      setBusy(false);
      onGenerating?.(false);
    }
  }

  if (format) {
    const chosen = formats.find((item) => item.extension === format)!;
    return (
      <Button
        size="lg"
        className="min-h-11 w-full"
        disabled={disabled || busy}
        onClick={() => void download(chosen)}
      >
        {busy ? (
          <Spinner aria-hidden data-icon="inline-start" />
        ) : (
          <Download data-icon="inline-start" />
        )}
        {busy ? "正在生成文件…" : "下载 " + chosen.name}
      </Button>
    );
  }

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size={!compact && size === "sm" ? "icon-sm" : "icon"}
          variant={compact ? "ghost" : "default"}
          disabled={busy}
          aria-label={compact ? "下载简历" : "选择导出格式"}
          title={compact ? "下载简历" : "选择导出格式"}
        >
          {compact ? <Download aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          {formats.map((format) => (
            <DropdownMenuItem
              key={format.extension}
              textValue={format.name}
              onSelect={() => void download(format)}
            >
              {format.name}
              {format.extension === "png" && (
                <span className="text-muted-foreground ms-auto text-xs">多页为 ZIP</span>
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  if (compact) return menu;
  return (
    <ButtonGroup aria-label="下载简历" aria-busy={busy} className={className}>
      <Button size={size} disabled={busy} onClick={() => void download(formats[0])}>
        {busy && <Spinner aria-hidden data-icon="inline-start" />}
        {busy ? "导出中…" : "下载 PDF"}
      </Button>
      <ButtonGroupSeparator />
      {menu}
    </ButtonGroup>
  );
}
