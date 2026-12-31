"use client";

import { Text } from "@/components/ui/typeset";
import { useRef } from "react";
import { ArrowRight, Expand, Paperclip, X } from "lucide-react";
import { PaperViewer } from "@/components/preview/paper-viewer";
import type { ImportCandidate } from "@/lib/storage/read-import";
import { DialogPanel } from "@/components/shared/dialogs";
import { useToast } from "@/components/shared/notifications";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription } from "@/components/ui/field";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { useOverlayFocus } from "@/hooks/use-overlay-focus";
import {
  importPrivacy,
  resumeImportExtensions,
  resumeImportMaxMb,
} from "@/lib/storage/import-formats";
import { ImportReview, reviewDescription } from "./import-review";
import { useResumeImport } from "./use-resume-import";
import { ImportIllustration } from "./import-illustration";
import { FileDropArea } from "@/components/shared/feedback";
import { useFileDrop } from "./use-file-drop";
import type { SupportedTemplateId } from "@/lib/contract/contract";

export function ResumeComposer({
  expanded,
  onExpand,
  text,
  preview,
  onTextChange,
  templateId,
}: {
  expanded: boolean;
  onExpand: () => void;
  text: string;
  preview?: ImportCandidate | null;
  onTextChange: (value: string) => void;
  templateId: SupportedTemplateId;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const importer = useResumeImport(templateId);
  const { busy, opening, parsed } = importer;
  const { rememberTrigger, restoreFocus } = useOverlayFocus();
  const hasText = Boolean(text.trim());
  const locked = busy || opening;

  function choose(files: FileList) {
    onExpand();
    toast.dismiss();
    if (files.length !== 1) {
      toast.error("请一次导入一份简历", "先选择一个文件，其他简历可以稍后单独导入。");
      return;
    }
    // If the user already typed something, let them review the file or return to that text.
    void importer.read(files[0], !hasText);
  }
  const dragging = useFileDrop(choose, locked || !!parsed);

  return (
    <div className="flex flex-col gap-3" data-import-zone="" onFocusCapture={rememberTrigger}>
      <input
        hidden
        type="file"
        ref={picker}
        aria-label="选择简历文件"
        accept={resumeImportExtensions.join(",")}
        onChange={(event) => {
          const files = event.currentTarget.files;
          if (files?.length) choose(files);
          event.currentTarget.value = "";
        }}
      />
      <div hidden={!expanded}>
        <Field data-disabled={locked || undefined}>
          <InputGroup aria-label="制作简历">
            <InputGroupTextarea
              aria-label="粘贴简历正文"
              aria-describedby="import-privacy"
              ref={input}
              value={text}
              disabled={locked}
              className="max-h-52 min-h-24"
              placeholder="粘贴你的经历，或拖入 PDF、Word、Markdown 文件…"
              onChange={(event) => onTextChange(event.target.value)}
              onPaste={(event) => {
                if (
                  event.clipboardData.files.length &&
                  !event.clipboardData.getData("text/plain")
                ) {
                  event.preventDefault();
                  choose(event.clipboardData.files);
                }
              }}
              onKeyDown={(event) => {
                if (
                  hasText &&
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing &&
                  (event.metaKey || event.ctrlKey)
                ) {
                  event.preventDefault();
                  void importer.read(text, true);
                }
              }}
            />
            <InputGroupAddon align="block-end" className="justify-between gap-1">
              <div className="flex items-center gap-1">
                <InputGroupButton
                  size="sm"
                  variant="secondary"
                  onClick={() => picker.current?.click()}
                  disabled={locked}
                  aria-describedby="import-privacy"
                  className="mobile-control"
                >
                  <Paperclip data-icon="inline-start" />
                  选择文件
                </InputGroupButton>
                {hasText && !locked && (
                  <InputGroupButton
                    aria-label="清空正文"
                    title="清空正文"
                    size="icon-sm"
                    className="mobile-icon"
                    onClick={() => {
                      onTextChange("");
                      input.current?.focus();
                    }}
                  >
                    <X />
                  </InputGroupButton>
                )}
              </div>
              {busy ? (
                <div className="flex items-center gap-1">
                  <Text as="span" role="status">
                    正在读取…
                  </Text>
                  <Button variant="secondary" type="button" onClick={importer.cancel}>
                    取消
                  </Button>
                </div>
              ) : hasText || opening ? (
                <PendingButton
                  type="button"
                  busy={opening}
                  size="lg"
                  className="mobile-control"
                  onClick={() => void importer.read(text, true)}
                >
                  {opening ? (
                    "正在打开…"
                  ) : (
                    <>
                      开始编辑
                      <ArrowRight data-icon="inline-end" />
                    </>
                  )}
                </PendingButton>
              ) : null}
            </InputGroupAddon>
          </InputGroup>
          {hasText && preview && (
            <div className="flex flex-wrap items-center justify-between gap-1">
              <Text as="span" muted size="sm" role="status">
                {preview.review.pending
                  ? "有内容待归类"
                  : preview.review.content.sections.length
                    ? "已识别 " + preview.review.content.sections.length + " 个章节"
                    : "已识别基本信息"}
              </Text>
              <PaperViewer
                title="简历实时预览"
                templateId={templateId}
                content={preview.review.content}
              >
                <Button type="button" variant="ghost" size="sm" className="mobile-control">
                  <Expand data-icon="inline-start" />
                  查看排版
                </Button>
              </PaperViewer>
            </div>
          )}
          <FieldDescription id="import-privacy">
            {importPrivacy}
            <Text as="span" className="whitespace-nowrap">
              上限 {resumeImportMaxMb} MB。
            </Text>
          </FieldDescription>
        </Field>
      </div>
      {dragging && (
        <div
          role="status"
          className="bg-background/95 pointer-events-none fixed inset-0 z-50 grid place-content-center justify-items-center gap-3 px-5 text-center"
        >
          <FileDropArea dragging hintId="home-drop-hint" hint={importPrivacy}>
            <ImportIllustration />
            <Text as="strong">松开文件，导入简历</Text>
          </FileDropArea>
        </div>
      )}
      <Dialog
        open={!!parsed}
        onOpenChange={(open) => {
          if (!open) importer.cancel();
        }}
      >
        <DialogPanel size="review" onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle>核对导入内容</DialogTitle>
            <DialogDescription>{reviewDescription}</DialogDescription>
          </DialogHeader>
          {parsed && <ImportReview importer={importer} parsed={parsed} />}
        </DialogPanel>
      </Dialog>
    </div>
  );
}
