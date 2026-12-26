"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  EyeOff,
  Link2,
  PenLine,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldGroup, FieldTitle } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { dateIssue, monthInput, normalizeMonth, type Selection } from "@/lib/storage/authoring";
import {
  isRichTextOnlySection,
  type ResumeSection,
  type ResumeSectionItem,
} from "@/lib/contract/contract";
import { appendExampleHtml } from "@/lib/templates/writing-examples";
import { TiptapEditor } from "./tiptap-editor";
import { WritingExamplesHelper } from "./writing-examples-helper";
import { LabeledInput } from "./labeled-input";

const labels = {
  work: ["公司名称", "岗位名称", "工作成果"],
  education: ["学校名称", "专业与学历", "学习经历"],
  projects: ["项目名称", "项目角色", "项目成果"],
  portfolio: ["作品名称", "作品类型", "作品说明"],
  research: ["课题名称", "研究方向", "研究成果"],
  awards: ["奖项名称", "颁发单位", "获奖说明"],
  campus: ["组织名称", "担任职务", "活动经历"],
};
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
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="章节操作" title="章节操作">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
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
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function MonthField({
  name,
  value,
  error,
  disabled,
  onChange,
}: {
  name: "start_month" | "end_month";
  value: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [typing, setTyping] = useState<string>();
  // The model stays exportable even when the user goes straight from a one-digit month to confirm.
  const draft = typing !== undefined && normalizeMonth(typing) === value ? typing : undefined;
  const incomplete = draft !== undefined && /^\d{0,4}([-./年][01]?)?$/.test(draft);
  return (
    <LabeledInput
      id={"entry-" + name}
      inputMode="numeric"
      placeholder={disabled ? "至今" : "例如 2024-06"}
      maxLength={16}
      autoComplete="off"
      label={name === "start_month" ? "开始月份" : "结束月份"}
      value={disabled ? "" : (draft ?? value)}
      disabled={disabled}
      error={incomplete ? undefined : error}
      onChange={(e) => {
        const next = monthInput(e.target.value);
        setTyping(next);
        onChange(normalizeMonth(next));
      }}
      onBlur={() => setTyping(undefined)}
    />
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
  const names =
    section.type in labels
      ? labels[section.type as keyof typeof labels]
      : ["名称", "补充说明", "经历说明"];
  const description = rich ? section.title : names[2];
  const body = rich ? section.rich_text_html : (item?.content_html ?? "");
  const error = item ? dateIssue(item) : undefined;
  return (
    <FieldGroup className="gap-5">
      {item && (
        <>
          <LabeledInput
            id="entry-title"
            label={names[0]}
            maxLength={160}
            value={item.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
          <FieldGroup className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-3">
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
          <FieldGroup className="grid grid-cols-2 items-start gap-x-3 gap-y-2">
            <MonthField
              name="start_month"
              value={item.start_month}
              error={error?.field === "start_month" ? error.message : undefined}
              onChange={(start_month) => patch({ start_month })}
            />
            <MonthField
              name="end_month"
              value={item.end_month}
              disabled={item.is_current}
              error={error?.field === "end_month" ? error.message : undefined}
              onChange={(end_month) => patch({ end_month })}
            />
            <div className="col-span-full flex items-center justify-between gap-2">
              {!linkOpen && !item.link && !showLink && section.type !== "portfolio" ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setLinkOpen(true);
                    requestAnimationFrame(() => document.getElementById("entry-link")?.focus());
                  }}
                >
                  <Link2 data-icon="inline-start" />
                  添加链接
                </Button>
              ) : (
                <span />
              )}
              <Field orientation="horizontal" className="w-auto">
                <Switch
                  id="entry-is_current"
                  checked={item.is_current}
                  onCheckedChange={(checked) => patch({ is_current: checked })}
                />
                <FieldLabel htmlFor="entry-is_current">至今</FieldLabel>
              </Field>
            </div>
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
