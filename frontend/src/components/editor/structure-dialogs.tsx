"use client";
import { useState } from "react";
import { Eye, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FieldGroup } from "@/components/ui/field";
import { LabeledInput } from "./labeled-input";
import { getSelectableSections, SectionIcon } from "./section-list";
import { generateStableId } from "@/lib/storage/local-drafts";
import { stripHtmlToText, type ResumeSection } from "@/lib/contract/contract";

export type Prompt =
  | { kind: "add" }
  | { kind: "name"; section?: ResumeSection; value: string }
  | {
      kind: "confirm";
      title: string;
      description: string;
      action: string;
      proceed: () => void;
      destructive?: boolean;
    };

interface Props {
  prompt: Prompt;
  sections: readonly ResumeSection[];
  onCancel: () => void;
  add: (section: ResumeSection) => void;
  restore: (section: ResumeSection) => void;
  rename: (name: string, section?: ResumeSection) => void;
  restoreFocus: (event: Event) => void;
}

export function StructureDialogs({
  prompt,
  sections,
  onCancel,
  add,
  restore,
  rename,
  restoreFocus,
}: Props) {
  const [value, setValue] = useState(prompt.kind === "name" ? prompt.value : "");
  if (prompt.kind === "confirm")
    return (
      <AlertDialog
        open
        onOpenChange={(open) => {
          if (!open) onCancel();
        }}
      >
        <AlertDialogContent onCloseAutoFocus={restoreFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>{prompt.title}</AlertDialogTitle>
            <AlertDialogDescription>{prompt.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant={prompt.destructive ? "destructive" : "default"}
              className={prompt.destructive ? "dark:text-foreground" : undefined}
              onClick={(event) => {
                // The action may open another dialog. Close only this one.
                event.preventDefault();
                onCancel();
                prompt.proceed();
              }}
            >
              {prompt.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  const options = getSelectableSections(sections).filter((s) => !s.visible);
  const name =
    prompt.kind === "name" ? (prompt.section ? "章节名称" : "简历名称") : "自定义章节名称";
  function submit() {
    if (!value.trim()) return;
    if (prompt.kind === "name") rename(value.trim(), prompt.section);
    else
      add({
        id: generateStableId("sec"),
        type: "custom",
        title: value.trim(),
        visible: true,
        items: [],
        rich_text_html: "",
      });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent
        onCloseAutoFocus={restoreFocus}
        aria-describedby={undefined}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle>
            {prompt.kind === "add" ? "添加章节" : prompt.section ? "重命名章节" : "重命名简历"}
          </DialogTitle>
          {prompt.kind === "add" && (
            <DialogDescription>新章节确认后才会保存。隐藏的内容可以直接恢复。</DialogDescription>
          )}
        </DialogHeader>
        {prompt.kind === "add" && options.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {options.map((s) => {
              const exists = s.items.length > 0 || !!stripHtmlToText(s.rich_text_html);
              return (
                <Button
                  key={s.id}
                  variant="outline"
                  className="min-h-10 min-w-0 justify-start"
                  title={s.title}
                  onClick={() => (exists ? restore(s) : add(s))}
                >
                  {exists ? (
                    <Eye data-icon="inline-start" />
                  ) : (
                    <SectionIcon type={s.type} dataIcon="inline-start" />
                  )}
                  <span className="truncate">
                    {exists ? "恢复" : ""}
                    {s.title}
                  </span>
                </Button>
              );
            })}
          </div>
        )}
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <FieldGroup>
            <LabeledInput
              label={name}
              autoFocus={prompt.kind === "name"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              maxLength={name === "简历名称" ? 120 : 60}
              placeholder={prompt.kind === "add" ? "例如，开源贡献" : undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault();
              }}
            />
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
                取消
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!value.trim()}>
              {prompt.kind === "add" ? (
                <>
                  <Plus data-icon="inline-start" />
                  开始试填
                </>
              ) : (
                "保存名称"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
