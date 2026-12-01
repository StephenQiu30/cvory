"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Field, FieldLabel, FieldError, FieldGroup, FieldTitle } from "@/components/ui/field";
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
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={(event) => {
          if (focusEnd) {
            event.preventDefault();
            document.getElementById("entry-end")?.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {editing ? "编辑" : "添加"}
            {section.title}
          </DialogTitle>
        </DialogHeader>
        <FieldGroup>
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
          <div className="grid gap-3 sm:grid-cols-2">
            <LabeledInput
              label="开始月份"
              type="month"
              value={draft.start_month}
              onChange={(e) => patch({ start_month: e.target.value })}
            />
            <LabeledInput
              id="entry-end"
              label="结束月份"
              type="month"
              disabled={draft.is_current}
              aria-invalid={invalid}
              aria-describedby={invalid ? "entry-date-error" : undefined}
              value={draft.end_month}
              onChange={(e) => patch({ end_month: e.target.value })}
            />
          </div>
          {invalid && <FieldError id="entry-date-error">结束月份不能早于开始月份</FieldError>}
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
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button disabled={invalid} onClick={() => onSave(draft)}>
            保存经历
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
