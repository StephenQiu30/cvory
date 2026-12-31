"use client";

import { Text } from "@/components/ui/typeset";
import { useRef, useState, type ComponentProps } from "react";
import { ClipboardPaste, FileUp, FileText, Paperclip, X } from "lucide-react";
import { DialogPanel } from "@/components/shared/dialogs";
import { FieldInput } from "@/components/shared/form-controls";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupTextarea,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
} from "@/components/ui/input-group";
import { FileDropArea } from "@/components/shared/feedback";
import { IconButton } from "@/components/shared/icon-button";
import {
  Item,
  ItemMedia,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@/components/ui/item";
import { ImportIllustration } from "./import-illustration";
import { useFileDrop } from "./use-file-drop";
import {
  importPrivacy,
  resumeImportExtensions,
  resumeImportHint,
} from "@/lib/storage/import-formats";
import { validateFile } from "@/lib/storage/read-import";
import { useResumeImport, type ResumeImport } from "./use-resume-import";
import { ImportReview, reviewDescription } from "./import-review";

function SelectedFile({
  file,
  disabled,
  onRemove,
}: {
  file: File;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <Item className="min-w-0 flex-nowrap text-left" role="status">
      <ItemMedia variant="icon">
        <FileText />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="max-w-full">
          <Text as="span" className="truncate" title={file.name}>
            {file.name}
          </Text>
        </ItemTitle>
        <ItemDescription>
          {file.size < 1024
            ? file.size + " B"
            : file.size < 1048576
              ? Math.ceil(file.size / 1024) + " KB"
              : (file.size / 1048576).toFixed(1) + " MB"}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <IconButton label="移除文件" disabled={disabled} onClick={onRemove}>
          <X />
        </IconButton>
      </ItemActions>
    </Item>
  );
}

export function ImportForm({
  importer,
  disabled,
  onCancelInline,
  replacement,
}: {
  importer: ResumeImport;
  disabled?: boolean;
  onCancelInline?: () => void;
  replacement?: ComponentProps<typeof ImportReview>["replacement"];
}) {
  const [mode, setMode] = useState("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const { busy, parsed } = importer;
  const body = useRef<HTMLTextAreaElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [multiple, setMultiple] = useState(false);
  function select(files: FileList) {
    if (!files.length) return;
    setMultiple(files.length > 1);
    setFile(files.length === 1 ? files[0] : null);
  }
  const locked = busy || !!disabled;
  const dragging = useFileDrop(select, locked || !!parsed || mode !== "file", zone);
  const error = multiple ? "请一次只导入一份简历。" : file ? validateFile(file) : "";
  const ready = !locked && (mode === "file" ? !!file && !error : !!text.trim());
  if (parsed)
    return (
      <ImportReview
        importer={importer}
        parsed={parsed}
        disabled={disabled}
        replacement={replacement}
        onBack={() => setFile(null)}
      />
    );
  const cancel = (
    <Button variant="ghost" type="button" onClick={onCancelInline}>
      取消
    </Button>
  );
  const actions = (
    <>
      {onCancelInline ? cancel : <DialogClose asChild>{cancel}</DialogClose>}
      <PendingButton busy={busy} disabled={!ready} type="submit">
        {busy ? "正在识别…" : "识别并预览"}
      </PendingButton>
    </>
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const source = mode === "file" ? file : text;
        if (source && ready) void importer.read(source);
      }}
    >
      <FieldGroup>
        {onCancelInline && <FieldDescription>{importPrivacy}</FieldDescription>}
        {mode === "file" ? (
          <Field data-invalid={!!error} data-disabled={locked}>
            <FieldInput
              ref={input}
              type="file"
              id="resume-import-file"
              className="hidden"
              aria-label="简历文件"
              accept={resumeImportExtensions.join(",")}
              disabled={locked}
              aria-invalid={!!error}
              onChange={(event) => {
                if (event.target.files) select(event.target.files);
                event.target.value = "";
              }}
            />
            <div ref={zone}>
              <FileDropArea
                hintId="resume-import-hint"
                dragging={dragging}
                hint={
                  dragging ? (
                    "松开以选择简历"
                  ) : (
                    <>
                      {!file && (
                        <Text as="span" className="block">
                          拖放简历文件到这里
                        </Text>
                      )}
                      {resumeImportHint}
                    </>
                  )
                }
              >
                {file ? (
                  <SelectedFile file={file} disabled={locked} onRemove={() => setFile(null)} />
                ) : (
                  <ImportIllustration />
                )}
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="mobile-control"
                    disabled={locked}
                    aria-describedby={
                      error ? "resume-import-hint resume-import-error" : "resume-import-hint"
                    }
                    onClick={() => input.current?.click()}
                  >
                    <FileUp data-icon="inline-start" />
                    {file ? "重新选择" : "上传简历"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="mobile-control"
                    disabled={locked}
                    onClick={() => {
                      setMode("text");
                      setMultiple(false);
                    }}
                  >
                    <ClipboardPaste data-icon="inline-start" />
                    粘贴文本
                  </Button>
                </div>
              </FileDropArea>
            </div>
            {error && (
              <FieldError id="resume-import-error" role="alert">
                {error}
              </FieldError>
            )}
          </Field>
        ) : (
          <Field data-disabled={locked}>
            <FieldLabel className="sr-only" htmlFor="resume-import-text">
              简历正文
            </FieldLabel>
            <InputGroup>
              <InputGroupTextarea
                id="resume-import-text"
                value={text}
                disabled={locked}
                autoFocus
                onChange={(event) => setText(event.target.value)}
                placeholder="粘贴简历正文或 Markdown"
                ref={body}
                className="max-h-64 min-h-40 px-3 py-3 leading-6"
              />
              <InputGroupAddon
                align="block-end"
                className="bg-muted/50 justify-between rounded-b-lg py-2"
              >
                <InputGroupButton
                  size="sm"
                  className="mobile-control"
                  disabled={locked}
                  onClick={() => setMode("file")}
                >
                  <Paperclip data-icon="inline-start" />
                  返回文件导入
                </InputGroupButton>
                {text && (
                  <div className="flex items-center gap-1">
                    <InputGroupText>{text.length} 字符</InputGroupText>
                    <InputGroupButton
                      className="mobile-icon"
                      size="icon-sm"
                      aria-label="清空正文"
                      disabled={locked}
                      onClick={() => {
                        setText("");
                        body.current?.focus();
                      }}
                    >
                      <X />
                    </InputGroupButton>
                  </div>
                )}
              </InputGroupAddon>
            </InputGroup>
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
}

export function ResumeImportDialog({
  disabled,
  onCancelInline,
}: {
  disabled?: boolean;
  onCancelInline?: () => void;
}) {
  const importer = useResumeImport("classic-single");
  const form = (
    <ImportForm importer={importer} disabled={disabled} onCancelInline={onCancelInline} />
  );
  if (onCancelInline) return form;
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) importer.cancel();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="secondary" disabled={disabled}>
          <FileUp data-icon="inline-start" />
          导入简历
        </Button>
      </DialogTrigger>
      <DialogPanel size={importer.parsed ? "review" : "large"}>
        <DialogHeader>
          <DialogTitle>{importer.parsed ? "核对导入内容" : "导入简历"}</DialogTitle>
          <DialogDescription>
            {importer.parsed ? reviewDescription : importPrivacy}
          </DialogDescription>
        </DialogHeader>
        {form}
      </DialogPanel>
    </Dialog>
  );
}
