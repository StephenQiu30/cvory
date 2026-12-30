"use client";

import { useToast } from "@/components/shared/notifications";
import { ActionMenuContent } from "@/components/shared/action-menu";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  resumeLimitMessage,
  resumeJsonBackupSchema,
  type LocalResumeDocument,
} from "@/lib/contract/contract";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Download } from "lucide-react";
import {
  exportSnapshotDocxApiExportDocxPost,
  exportSnapshotPdfApiExportPdfPost,
  exportSnapshotPngApiExportPngPost,
} from "@/api/openApiExport";
import { Button } from "@/components/ui/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/ui/button-group";
import { PendingButton } from "@/components/shared/pending-button";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { downloadStem, suggestedDownloadName } from "@/lib/storage/download-name";
import { getExportErrorMessage } from "@/lib/request";

const formats = [
  {
    extension: "pdf",
    label: "PDF",
    description: "保留纸面布局，适合投递。",
    name: "PDF 文档",
    download: exportSnapshotPdfApiExportPdfPost,
  },
  {
    extension: "docx",
    label: "Word",
    description: "可编辑，分页可能随字体变化。",
    name: "Word 文档",
    download: exportSnapshotDocxApiExportDocxPost,
  },
  {
    extension: "png",
    label: "PNG",
    description: "多页图片将打包为 ZIP。",
    name: "PNG 图片",
    download: exportSnapshotPngApiExportPngPost,
  },
] as const;

export type ExportFormat = (typeof formats)[number]["extension"];

export function ReviewExportMenu({ onExport }: { onExport: (format: ExportFormat) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" className="hidden min-[821px]:inline-flex" aria-label="选择导出格式">
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <ActionMenuContent>
        <DropdownMenuGroup>
          {formats.map((format) => (
            <DropdownMenuItem key={format.extension} onSelect={() => onExport(format.extension)}>
              <Download />
              {format.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </ActionMenuContent>
    </DropdownMenu>
  );
}

export function ExportFormatPicker({
  value,
  onValueChange,
  disabled,
}: {
  value: ExportFormat;
  onValueChange: (format: ExportFormat) => void;
  disabled?: boolean;
}) {
  return (
    <>
      <ToggleGroup
        className="bg-muted w-full rounded-lg p-1"
        spacing={1}
        type="single"
        aria-label="导出格式"
        disabled={disabled}
        value={value}
        onValueChange={(next) => {
          const selected = formats.find((item) => item.extension === next);
          if (selected) onValueChange(selected.extension);
        }}
      >
        {formats.map((item) => (
          <ToggleGroupItem
            key={item.extension}
            value={item.extension}
            title={item.description}
            className="text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground min-h-11 min-w-0 flex-1 px-1 data-[state=on]:shadow-xs min-[821px]:min-h-9"
          >
            {value === item.extension && <Check aria-hidden data-icon="inline-start" />}
            {item.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p
        role="status"
        className="text-muted-foreground text-xs leading-5 max-[820px]:text-center max-[820px]:landscape:hidden"
      >
        {formats.find((item) => item.extension === value)?.description}
      </p>
    </>
  );
}

type ExportSnapshot = Pick<
  LocalResumeDocument,
  "title" | "contract_version" | "template_id" | "content"
>;

interface ResumeExportButtonProps {
  snapshot: ExportSnapshot;
  fileName?: string;
  beforeExport?: () => boolean;
  onGenerating?: (busy: boolean) => void;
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
  onGenerating,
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
  const toast = useToast();

  async function download(format: (typeof formats)[number]) {
    if (current.current || beforeExport?.() === false) return;
    const controller = new AbortController();
    current.current = { controller, snapshot };
    setBusy(true);
    onGenerating?.(true);
    toast.dismiss();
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
      const label = extension === "docx" ? "Word" : extension.toUpperCase();
      toast.success(`已生成 ${label}`, "请在浏览器的下载列表中查看。");
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      const message = resumeLimitMessage(error) ?? (await getExportErrorMessage(error));
      if (!controller.signal.aborted) toast.error("导出未完成", message);
    } finally {
      if (controller.signal.aborted && current.current)
        toast.info("稿件已更新", "请重新校对后下载。");
      current.current = null;
      setBusy(false);
      onGenerating?.(false);
    }
  }

  if (format) {
    const chosen = formats.find((item) => item.extension === format)!;
    return (
      <PendingButton
        size="lg"
        className="min-h-11 w-full"
        busy={busy}
        disabled={disabled}
        icon={<Download data-icon="inline-start" />}
        onClick={() => void download(chosen)}
      >
        {busy ? "正在生成文件…" : "下载 " + chosen.name}
      </PendingButton>
    );
  }

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          className={compact ? "mobile-icon" : undefined}
          size={!compact && size === "sm" ? "icon-sm" : "icon"}
          variant={compact ? "ghost" : "default"}
          disabled={busy}
          aria-label={compact ? "下载简历" : "选择导出格式"}
          title={compact ? "下载简历" : "选择导出格式"}
        >
          {compact ? <Download aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </Button>
      </DropdownMenuTrigger>
      <ActionMenuContent>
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
      </ActionMenuContent>
    </DropdownMenu>
  );
  if (compact) return menu;
  return (
    <ButtonGroup aria-label="下载简历" aria-busy={busy} className={className}>
      <PendingButton size={size} busy={busy} onClick={() => void download(formats[0])}>
        {busy ? "导出中…" : "下载 PDF"}
      </PendingButton>
      <ButtonGroupSeparator />
      {menu}
    </ButtonGroup>
  );
}
