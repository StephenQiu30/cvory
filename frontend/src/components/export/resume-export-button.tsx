"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import {
  exportSnapshotDocxApiExportDocxPost,
  exportSnapshotPdfApiExportPdfPost,
  exportSnapshotPngApiExportPngPost,
} from "@/api/openApiExport";
import { Button } from "@/components/ui/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getExportErrorMessage } from "@/lib/request";

const formats = [
  {
    extension: "pdf",
    name: "PDF 文档",
    description: "A4 固定版式",
    download: exportSnapshotPdfApiExportPdfPost,
  },
  {
    extension: "docx",
    name: "Word 文档",
    description: "可编辑的 .docx 文件",
    download: exportSnapshotDocxApiExportDocxPost,
  },
  {
    extension: "png",
    name: "PNG 图片",
    description: "多页打包为 ZIP",
    download: exportSnapshotPngApiExportPngPost,
  },
] as const;

interface ResumeExportButtonProps {
  snapshot: API.ExportSnapshotPdfRequest;
  beforeExport?: () => boolean;
  onError: (error: string | null) => void;
  size?: "default" | "sm";
  className?: string;
  compact?: boolean;
}

export function ResumeExportButton({
  snapshot,
  beforeExport,
  onError,
  size = "default",
  className,
  compact = false,
}: ResumeExportButtonProps) {
  const current = useRef<{
    controller: AbortController;
    snapshot: API.ExportSnapshotPdfRequest;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => current.current?.controller.abort(), []);
  useEffect(() => {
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

  async function download(format: (typeof formats)[number]) {
    if (current.current || beforeExport?.() === false) return;
    const controller = new AbortController();
    current.current = { controller, snapshot };
    setBusy(true);
    onError(null);
    try {
      const blob: unknown = await format.download(snapshot, {
        responseType: "blob",
        signal: controller.signal,
        timeout: 120_000,
      });
      if (controller.signal.aborted) return;
      if (!(blob instanceof Blob) || !blob.size) throw new Error("导出文件为空");
      const extension = blob.type.split(";")[0] === "application/zip" ? "zip" : format.extension;
      const title =
        snapshot.title
          .replace(/[\\/:*?"<>|]/g, "_")
          .trim()
          .replace(/[. ]+$/, "") || "cvory-resume";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${title}.${extension}`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      if (!controller.signal.aborted) onError(getExportErrorMessage(error));
    } finally {
      current.current = null;
      setBusy(false);
    }
  }

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size={compact ? "icon-xs" : size === "sm" ? "icon-sm" : "icon"}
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
              <span className="flex flex-col">
                <span>{format.name}</span>
                <span className="text-muted-foreground text-xs">{format.description}</span>
              </span>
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
        {busy ? "导出中…" : "下载 PDF"}
      </Button>
      <ButtonGroupSeparator />
      {menu}
    </ButtonGroup>
  );
}
