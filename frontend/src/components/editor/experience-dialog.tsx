"use client";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Field, FieldLabel, FieldError, FieldGroup, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { LabeledInput } from "./labeled-input";
import { TiptapEditor } from "./tiptap-editor";
import { WritingExamplesHelper } from "./writing-examples-helper";
import {
  isDateRangeInverted,
  type ResumeSection,
  type ResumeSectionItem,
} from "@/lib/contract/contract";
import { appendExampleHtml } from "@/lib/templates/writing-examples";
import { generateStableId } from "@/lib/storage/local-drafts";

export function newExperience(): ResumeSectionItem {
  return {
    id: generateStableId("item"),
    title: "",
    subtitle: "",
    start_month: "",
    end_month: "",
    is_current: false,
    location: "",
    link: "",
    content_html: "",
  };
}
export function withExperience(section: ResumeSection, item: ResumeSectionItem): ResumeSection {
  const found = section.items.some((existing) => existing.id === item.id);
  return {
    ...section,
    items: found
      ? section.items.map((existing) => (existing.id === item.id ? item : existing))
      : [...section.items, item],
  };
}
interface ExperienceDialogProps {
  readonly preview: React.ReactNode;
  section: ResumeSection;
  editing: boolean;
  draft: ResumeSectionItem;
  onPatch: (change: Partial<ResumeSectionItem>) => void;
  focusEnd?: boolean;
  onClose: () => void;
  onSave: (value: ResumeSectionItem) => void;
  onCloseAutoFocus: (event: Event) => void;
}
export function ExperienceDialog({
  preview,
  section,
  editing,
  draft,
  onPatch: patch,
  focusEnd,
  onClose,
  onSave,
  onCloseAutoFocus,
}: ExperienceDialogProps) {
  const invalid = isDateRangeInverted(draft.start_month, draft.end_month, draft.is_current);
  const labels =
    section.type === "work"
      ? ["公司名称", "岗位名称"]
      : section.type === "education"
        ? ["学校名称", "专业与学历"]
        : section.type === "projects"
          ? ["项目名称", "项目角色"]
          : ["名称", "补充说明"];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[90dvh] flex-col sm:max-w-lg lg:grid lg:h-[88dvh] lg:max-w-[min(92vw,84rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-[auto_minmax(0,1fr)_auto]"
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={(event) => {
          if (focusEnd) {
            event.preventDefault();
            document.getElementById("entry-end")?.focus();
          }
        }}
      >
        <DialogHeader className="lg:col-span-2">
          <DialogTitle>
            {editing ? "编辑" : "添加"}
            {section.title}
          </DialogTitle>
        </DialogHeader>
        <FieldGroup className="min-h-0 overflow-y-auto px-1 py-1">
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <LabeledInput
              label={labels[0]}
              value={draft.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
            <LabeledInput
              label={labels[1]}
              value={draft.subtitle}
              onChange={(e) => patch({ subtitle: e.target.value })}
            />
          </FieldGroup>
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <LabeledInput
              label="开始月份"
              type="month"
              value={draft.start_month}
              onChange={(e) => patch({ start_month: e.target.value })}
            />
            <Field
              data-disabled={draft.is_current || undefined}
              data-invalid={invalid || undefined}
            >
              <FieldLabel htmlFor="entry-end">结束月份</FieldLabel>
              <Input
                id="entry-end"
                type="month"
                disabled={draft.is_current}
                aria-invalid={invalid}
                aria-describedby={invalid ? "entry-date-error" : undefined}
                value={draft.end_month}
                onChange={(e) => patch({ end_month: e.target.value })}
              />
              {invalid && <FieldError id="entry-date-error">结束月份不能早于开始月份</FieldError>}
            </Field>
          </FieldGroup>
          <Field orientation="horizontal">
            <Switch
              id="entry-current"
              checked={draft.is_current}
              onCheckedChange={(checked) =>
                patch({ is_current: checked, end_month: checked ? "" : draft.end_month })
              }
            />
            <FieldLabel htmlFor="entry-current">至今</FieldLabel>
          </Field>
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <LabeledInput
              label="地点"
              value={draft.location}
              onChange={(e) => patch({ location: e.target.value })}
            />
            <LabeledInput
              label="相关链接"
              placeholder="https://…"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={draft.link}
              onChange={(e) => patch({ link: e.target.value })}
            />
          </FieldGroup>
          <Field>
            <FieldTitle>经历说明</FieldTitle>
            <WritingExamplesHelper
              sectionType={section.type}
              onInsertHtml={(snippetHtml) =>
                patch({ content_html: appendExampleHtml(draft.content_html, snippetHtml) })
              }
            />
            <TiptapEditor
              ariaLabel="经历说明"
              value={draft.content_html}
              onChange={(content_html) => patch({ content_html })}
            />
          </Field>
        </FieldGroup>
        <div
          className="bg-muted/50 hidden min-h-0 overflow-auto rounded-lg p-4 lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:block"
          aria-label="经历实时预览"
        >
          <div className="shadow-sm">{preview}</div>
        </div>
        <DialogFooter className="lg:col-start-1 lg:row-start-3">
          <DialogClose asChild>
            <Button type="button" variant="outline">
              取消
            </Button>
          </DialogClose>
          <Button disabled={invalid} onClick={() => onSave(draft)}>
            保存经历
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
