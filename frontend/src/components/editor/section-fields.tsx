"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Link2,
  PenLine,
  Trash2,
} from "lucide-react";
import { MoreActions } from "@/components/shared/action-menu";
import { LabeledInput } from "@/components/shared/form-controls";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldGroup, FieldTitle } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { entryLabels, dateIssue, type Selection } from "@/lib/storage/authoring";
import {
  isRichTextOnlySection,
  type ResumeSection,
  type ResumeSectionItem,
} from "@/lib/contract/contract";
import { appendExampleHtml } from "@/lib/templates/writing-examples";
import { MonthPicker } from "./month-picker";
import { TiptapEditor } from "./tiptap-editor";
import { WritingExamplesHelper } from "./writing-examples-helper";

type Commands = {
  select: (target: Selection) => void;
  move: (itemId: string, targetId: string) => void;
  rename: () => void;
  hide: () => void;
  remove: (item?: ResumeSectionItem) => void;
};
export function SectionActions({
  section,
  item,
  commands,
}: {
  section: ResumeSection;
  item?: ResumeSectionItem;
  commands: Commands;
}) {
  const at = section.items.findIndex((i) => i.id === item?.id);
  const previous = section.items[at - 1],
    next = section.items[at + 1];
  function navigate(to: ResumeSectionItem) {
    commands.select({ sectionId: section.id, itemId: to.id });
  }
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1">
      {item && section.items.length > 1 && (
        <>
          <Button
            variant="ghost"
            size="icon"
            disabled={!previous}
            aria-label="上一条"
            title="上一条"
            onClick={() => navigate(previous)}
          >
            <ChevronLeft />
          </Button>
          <span className="text-muted-foreground text-xs tabular-nums" aria-live="polite">
            {at + 1} / {section.items.length}
          </span>
          <Button
            variant="ghost"
            size="icon"
            disabled={!next}
            aria-label="下一条"
            title="下一条"
            onClick={() => navigate(next)}
          >
            <ChevronRight />
          </Button>
        </>
      )}
      <MoreActions label="章节操作">
        {item && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuItem
                disabled={!previous}
                onSelect={() => commands.move(item.id, previous.id)}
              >
                <ArrowUp />
                上移这条经历
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!next} onSelect={() => commands.move(item.id, next.id)}>
                <ArrowDown />
                下移这条经历
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => commands.remove(item)}>
                <Trash2 />
                删除这条经历
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={commands.rename}>
            <PenLine />
            重命名章节
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={commands.hide}>
            <EyeOff />
            隐藏章节
          </DropdownMenuItem>
          {section.type === "custom" && (
            <DropdownMenuItem variant="destructive" onSelect={() => commands.remove()}>
              <Trash2 />
              删除章节
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
      </MoreActions>
    </div>
  );
}

interface FieldsProps {
  section: ResumeSection;
  item?: ResumeSectionItem;
  focusBody?: number;
  showLink: boolean;
  patch: (change: Partial<ResumeSectionItem>) => void;
  editBody: (value: string) => void;
}
export function SectionFields({
  section,
  item,
  focusBody,
  showLink,
  patch,
  editBody,
}: FieldsProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const rich = isRichTextOnlySection(section.type);
  const names = entryLabels(section.type);
  const description = rich ? section.title : names[2];
  const body = rich ? section.rich_text_html : (item?.content_html ?? "");
  const error = item ? dateIssue(item) : undefined;
  return (
    <FieldGroup className="@container/entry gap-5">
      {item && (
        <>
          <FieldGroup className="grid grid-cols-2 gap-3 @min-[30rem]/entry:grid-cols-[1.25fr_1fr_0.75fr] [&>:first-child]:col-span-full @min-[30rem]/entry:[&>:first-child]:col-span-1">
            <LabeledInput
              id="entry-title"
              label={names[0]}
              maxLength={160}
              value={item.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
            <LabeledInput
              id="entry-subtitle"
              label={names[1]}
              maxLength={160}
              value={item.subtitle}
              onChange={(e) => patch({ subtitle: e.target.value })}
            />
            <LabeledInput
              id="entry-location"
              label="城市"
              maxLength={80}
              value={item.location}
              onChange={(e) => patch({ location: e.target.value })}
            />
          </FieldGroup>
          <FieldGroup className="grid grid-cols-2 items-start gap-x-3 gap-y-2 @min-[26rem]/entry:grid-cols-[1fr_1fr_auto]">
            <MonthPicker
              name="start_month"
              value={item.start_month}
              other={item.is_current ? "" : item.end_month}
              error={error?.field === "start_month" ? error.message : undefined}
              onChange={(start_month) => patch({ start_month })}
            />
            <MonthPicker
              name="end_month"
              value={item.end_month}
              other={item.start_month}
              disabled={item.is_current}
              error={error?.field === "end_month" ? error.message : undefined}
              onChange={(end_month) => patch({ end_month })}
            />
            <Field
              orientation="horizontal"
              className="col-start-2 row-start-2 min-h-8 w-auto justify-self-end max-[821px]:min-h-11 @min-[26rem]/entry:col-start-3 @min-[26rem]/entry:row-start-1 @min-[26rem]/entry:mt-6"
            >
              <Switch
                id="entry-is_current"
                checked={item.is_current}
                onCheckedChange={(checked) => patch({ is_current: checked })}
              />
              <FieldLabel htmlFor="entry-is_current">至今</FieldLabel>
            </Field>
            {!linkOpen && !item.link && !showLink && section.type !== "portfolio" && (
              <Button
                variant="ghost"
                size="sm"
                className="col-start-1 row-start-2 justify-self-start max-[821px]:min-h-11"
                onClick={() => {
                  setLinkOpen(true);
                  requestAnimationFrame(() => document.getElementById("entry-link")?.focus());
                }}
              >
                <Link2 data-icon="inline-start" />
                添加链接
              </Button>
            )}
            {(linkOpen || item.link || showLink || section.type === "portfolio") && (
              <LabeledInput
                wide
                label="相关链接"
                id="entry-link"
                inputMode="url"
                maxLength={300}
                placeholder="https://…"
                autoCapitalize="none"
                spellCheck={false}
                value={item.link}
                onChange={(e) => {
                  setLinkOpen(true);
                  patch({ link: e.target.value });
                }}
              />
            )}
          </FieldGroup>
        </>
      )}
      {(item || rich) && (
        <Field className="min-w-0">
          <FieldTitle>{description}</FieldTitle>
          <TiptapEditor
            focusRequest={focusBody}
            ariaLabel={description}
            value={body}
            onChange={editBody}
          />
          <WritingExamplesHelper
            sectionType={section.type}
            onInsertHtml={(snippet) => editBody(appendExampleHtml(body, snippet))}
          />
        </Field>
      )}
    </FieldGroup>
  );
}
