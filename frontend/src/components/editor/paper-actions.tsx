"use client";

import { ArrowDown, ArrowUp, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { IconButton } from "@/components/shared/icon-button";
import {
  hasPrintableItemContent,
  isRichTextOnlySection,
  stripHtmlToText,
} from "@/lib/contract/contract";
import type { useAuthoring } from "./use-authoring";

export type PaperCommands = Pick<
  ReturnType<typeof useAuthoring>,
  "list" | "begin" | "removeFromPaper" | "openPrompt"
>;

export function paperTarget(element: Element, viewport: HTMLElement, field?: string) {
  const section = element.closest<HTMLElement>("section[data-resume-section]");
  if (!section?.dataset.resumeSection || !viewport.contains(section)) return;
  const heading = element.closest<HTMLElement>(".paper-heading");
  const entry = heading ? null : element.closest<HTMLElement>("[data-resume-item]");
  const block = heading ?? entry ?? section;
  const bounds = viewport.getBoundingClientRect();
  const rect = (
    entry?.querySelector(".paper-entry-heading, .resume-richtext") ?? block
  ).getBoundingClientRect();
  return {
    sectionId: section.dataset.resumeSection,
    itemId: entry?.dataset.resumeItem,
    element: block,
    field,
    hit: element instanceof HTMLElement ? element : block,
    top:
      viewport.scrollTop + Math.max(2, rect.top - bounds.top - (window.innerWidth < 821 ? 54 : 34)),
    right: Math.max(4, bounds.right - rect.right) - viewport.scrollLeft,
  };
}

export type PaperTarget = NonNullable<ReturnType<typeof paperTarget>>;

export function PaperActions({
  target,
  commands,
  edit,
  close,
}: {
  target: PaperTarget;
  commands: PaperCommands;
  edit: () => void;
  close: () => void;
}) {
  const { list, begin, removeFromPaper } = commands;
  const sections = list.sections.filter(
    (s) =>
      s.visible &&
      (isRichTextOnlySection(s.type)
        ? !!stripHtmlToText(s.rich_text_html)
        : s.items.some(hasPrintableItemContent))
  );
  const section = sections.find((s) => s.id === target.sectionId);
  if (!section) return null;
  const items = section.items.filter(hasPrintableItemContent);
  const item = items.find((i) => i.id === target.itemId);
  if (target.itemId && !item) return null;
  const rows = item ? items : sections;
  const index = rows.findIndex((row) => row.id === (item ?? section).id);
  const name = item ? "经历" : "章节";
  const hide = !item && section.type !== "custom";
  function move(to: string) {
    if (item) list.moveItem(target.sectionId, item.id, to);
    else list.move(target.sectionId, to);
  }
  return (
    <div
      role="group"
      aria-label={"调整" + name}
      data-paper-actions=""
      className="bg-popover text-popover-foreground ring-border absolute z-10 flex items-center rounded-lg p-1 shadow-md ring-1 print:hidden"
      style={{ top: target.top, right: target.right }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          close();
          target.element.closest<HTMLElement>('[role="button"]')?.focus({ preventScroll: true });
        }
      }}
    >
      <IconButton
        size="icon-sm"
        label={"编辑" + name}
        onClick={() => {
          if (!item && !isRichTextOnlySection(section.type)) {
            close();
            commands.openPrompt({ kind: "name", section, value: section.title });
          } else edit();
        }}
      >
        <Pencil />
      </IconButton>
      <IconButton
        size="icon-sm"
        label={isRichTextOnlySection(section.type) ? "添加章节" : "添加经历"}
        onClick={() => {
          close();
          if (isRichTextOnlySection(section.type)) list.onAdd();
          else begin(section);
        }}
      >
        <Plus />
      </IconButton>
      <IconButton
        size="icon-sm"
        label={"上移" + name}
        disabled={!index}
        onClick={() => {
          close();
          move(rows[index - 1].id);
        }}
      >
        <ArrowUp />
      </IconButton>
      <IconButton
        size="icon-sm"
        label={"下移" + name}
        disabled={index === rows.length - 1}
        onClick={() => {
          close();
          move(rows[index + 1].id);
        }}
      >
        <ArrowDown />
      </IconButton>
      <IconButton
        size="icon-sm"
        label={hide ? "隐藏章节" : "删除" + name}
        className={hide ? undefined : "hover:text-destructive"}
        onClick={() => {
          close();
          if (hide) list.toggle(section);
          else removeFromPaper(section, item);
        }}
      >
        {hide ? <EyeOff /> : <Trash2 />}
      </IconButton>
    </div>
  );
}
