"use client";
import { useRef, useState } from "react";
import {
  addToContent,
  blankItem,
  canAdd,
  previewSelection,
  replaceItem,
  resolveSelection,
  sameRevision,
  nextSection,
  selectionFieldId,
  startSelection,
  updateSection,
  type Addition,
  type Selection,
} from "@/lib/storage/authoring";
import { generateStableId } from "@/lib/storage/local-drafts";
import {
  isRichTextOnlySection,
  stripHtmlToText,
  type LocalResumeDocument,
  type ResumeContent,
  type ResumeSection,
  type ResumeSectionItem,
  type StyleOverrides,
} from "@/lib/contract/contract";
import type { EditorTab } from "@/components/layout/editor-layout";
import { moveById } from "./sortable-list";
import type { Prompt } from "./structure-dialogs";
import type { useEditorDocument } from "./use-editor-document";

interface Pending extends Addition {
  base: LocalResumeDocument;
  untouched: boolean;
}

// Show the selected heading at the top. Near the end, include complete preceding headings.
function revealForm(fields: HTMLElement) {
  let first = fields.querySelector("[data-active-form]");
  const top = fields.getBoundingClientRect().top - fields.scrollTop;
  const limit = fields.scrollHeight - fields.clientHeight;
  while (first && first.getBoundingClientRect().top - top > limit) {
    first = first.previousElementSibling;
  }
  fields.scrollTop = first ? first.getBoundingClientRect().top - top : 0;
}

export function useAuthoring({
  doc,
  history,
  toast,
  restoreFocus,
}: ReturnType<typeof useEditorDocument>) {
  const [position, setPosition] = useState<Selection>(startSelection);
  const [tab, setTab] = useState<EditorTab>("edit");
  const [folded, setFolded] = useState(false);
  const [pending, setPending] = useState<Pending>();
  const [prompt, setPrompt] = useState<Prompt>();
  const [request, setRequest] = useState({ index: 0, body: false });
  const [markdown, setMarkdown] = useState<string | null>(null);
  const nextFocus = useRef<Selection | null>(null);
  const afterDialog = useRef<Selection | null>(null);
  const content = pending ? addToContent(pending.base.content, pending) : doc.content;
  const selection = resolveSelection(
    content,
    pending ? { sectionId: pending.section.id, itemId: pending.item?.id } : position
  );
  const section = content.sections.find((s) => s.id === selection.sectionId);
  const item = section?.items.find((i) => i.id === selection.itemId);
  const following = nextSection(doc.content, selection.sectionId);
  const stale = !!pending && !sameRevision(pending.base, doc);
  const destination = doc.content.sections.find((s) => s.id === pending?.section.id);
  function reviewAddition() {
    if (!pending) return;
    // Keep the user's text even if a second tab removed or edited its destination.
    const reusable =
      destination &&
      destination.type === pending.section.type &&
      !destination.items.some((row) => row.id === pending.item?.id) &&
      (pending.item || !stripHtmlToText(destination.rich_text_html));
    const section = reusable
      ? { ...destination, rich_text_html: pending.section.rich_text_html, visible: true }
      : { ...pending.section, id: generateStableId("sec"), items: [] };
    setPending({ ...pending, section, createSection: !reusable, base: doc });
    toast.info(
      reusable ? "已载入最新稿，试填内容已保留。" : "试填内容已保留为独立新章节，请核对后再添加。"
    );
  }
  function change(fn: (content: ResumeContent) => ResumeContent, typing = false) {
    history.change((current) => ({ ...current, content: fn(current.content) }), typing);
  }
  function setStyle(style_overrides: StyleOverrides) {
    // Formatting belongs to the saved document, even when a new entry is being tried.
    const apply = (content: ResumeContent) => ({ ...content, style_overrides });
    if (pending && !stale) {
      setPending({ ...pending, base: { ...pending.base, content: apply(pending.base.content) } });
    }
    change(apply);
  }
  function scheduleFieldFocus(target: Selection, restoring = false) {
    const origin = document.activeElement;
    nextFocus.current = target;
    requestAnimationFrame(() => {
      if (nextFocus.current !== target) return;
      nextFocus.current = null;
      const fields = document.getElementById("editor-fields");
      const active = document.activeElement;
      // Radix portals (including the month picker) live outside the form. A newer
      // choice in either place takes priority over deferred chapter autofocus.
      const editing =
        fields?.contains(active) ||
        active?.closest('[role="dialog"], [role="listbox"], [role="menu"]');
      if (!fields || (editing && (restoring || active !== origin))) return;
      revealForm(fields);
      if (!target.field && !restoring) return;
      const input =
        target.field === "body"
          ? fields.querySelector<HTMLElement>('[contenteditable="true"]')
          : document.getElementById(selectionFieldId(target));
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    });
  }
  function focus(target: Selection) {
    setFolded(false);
    setRequest((n) => ({ index: n.index + 1, body: target.field === "body" }));
    if (prompt) afterDialog.current = target;
    else scheduleFieldFocus(target);
  }
  function commit(target: Selection) {
    toast.dismiss();
    setMarkdown(null);
    setPosition(target);
    setTab("edit");
    focus(target);
  }
  function guard(action: () => void) {
    if (!pending || pending.untouched) {
      if (pending) setPending(undefined);
      action();
      return;
    }
    setPrompt({
      kind: "confirm",
      title: "放弃这次新增？",
      description: "试填内容还没加入简历，放弃后不会保留。",
      destructive: true,
      action: "放弃新增",
      proceed: () => {
        setPending(undefined);
        setTab("edit");
        action();
      },
    });
  }
  function begin(s: ResumeSection, field?: string) {
    toast.dismiss();
    const temp = isRichTextOnlySection(s.type) ? undefined : blankItem(generateStableId("entry"));
    const existing = doc.content.sections.find((section) => section.id === s.id);
    setPending({
      // Entering a visible, empty chapter has no side effects. A newly named chapter is already work.
      untouched: !!existing?.visible && !!temp,
      section: { ...s, visible: true },
      item: temp,
      createSection: !existing,
      base: doc,
    });
    setPrompt(undefined);
    setMarkdown(null);
    setTab("edit");
    focus({ sectionId: s.id, itemId: temp?.id, field: field ?? (temp ? "title" : "body") });
  }
  function select(target: Selection) {
    if (pending && target.sectionId === selection.sectionId && target.itemId === selection.itemId) {
      setTab("edit");
      focus(target);
      return;
    }
    guard(() => {
      const next = doc.content.sections.find((s) => s.id === target.sectionId);
      if (next && !isRichTextOnlySection(next.type) && !next.items.length)
        begin(next, target.field);
      else commit(resolveSelection(doc.content, target));
    });
  }
  function selectOnPaper(target: Selection) {
    if (pending || markdown !== null) return;
    nextFocus.current = null;
    setPosition(resolveSelection(doc.content, target));
    setFolded(false);
    requestAnimationFrame(() => {
      const fields = document.getElementById("editor-fields");
      if (fields) revealForm(fields);
      const panel = document.getElementById("paper-correction");
      panel
        ?.querySelector<HTMLElement>(
          "input:not([hidden]),[contenteditable=true],button[role=combobox]"
        )
        ?.focus({ preventScroll: true });
    });
  }
  function advance() {
    if (following)
      select({
        sectionId: following.id,
        field: isRichTextOnlySection(following.type) ? "body" : "title",
      });
  }
  function patch(delta: Partial<ResumeSectionItem>) {
    if (!item || !section) return;
    const updated = { ...item, ...delta };
    if (pending) setPending({ ...pending, item: updated, untouched: false });
    else change((c) => updateSection(c, section.id, (s) => replaceItem(s, updated)), true);
  }
  function editBody(value: string) {
    if (!section) return;
    if (item) patch({ content_html: value });
    else if (pending)
      setPending({ ...pending, section: { ...pending.section, rich_text_html: value } });
    else
      change((c) => updateSection(c, section.id, (s) => ({ ...s, rich_text_html: value })), true);
  }
  function add() {
    if (!pending || !canAdd(pending) || stale) return;
    change((c) => addToContent(c, pending));
    setPending(undefined);
    commit(selection);
    toast.success("已添加到「" + pending.section.title + "」。");
  }
  function cancel() {
    setPending(undefined);
    commit(resolveSelection(doc.content, position));
  }
  function toggle(s: ResumeSection) {
    guard(() => {
      change((c) => updateSection(c, s.id, (old) => ({ ...old, visible: !old.visible })));
      if (s.visible && position.sectionId === s.id) setPosition(startSelection);
      setFolded(false);
      toast.success(s.visible ? `已隐藏「${s.title}」。` : `已恢复「${s.title}」。`);
    });
  }
  function move(from: string, to: string) {
    guard(() => change((c) => ({ ...c, sections: moveById(c.sections, from, to) })));
  }
  function moveItem(id: string, from: string, to: string) {
    guard(() =>
      change((c) => updateSection(c, id, (s) => ({ ...s, items: moveById(s.items, from, to) })))
    );
  }
  function remove(entry?: ResumeSectionItem) {
    if (!section) return;
    const title = entry?.title || entry?.subtitle || section.title;
    setPrompt({
      kind: "confirm",
      title: `删除「${title}」？`,
      description: entry
        ? "将从本稿移除这一条经历。可用撤销恢复。"
        : "章节和其中所有经历会一起移除。可用撤销恢复。",
      destructive: true,
      action: "确认删除",
      proceed: () => {
        if (entry) {
          const others = section.items.filter((i) => i.id !== entry.id);
          change((c) =>
            updateSection(c, section.id, (s) => ({
              ...s,
              items: s.items.filter((i) => i.id !== entry.id),
            }))
          );
          commit({ sectionId: section.id, itemId: others[0]?.id });
        } else {
          change((c) => ({ ...c, sections: c.sections.filter((s) => s.id !== section.id) }));
          commit(startSelection);
        }
      },
    });
  }
  function switchTab(next: EditorTab) {
    toast.dismiss();
    if (pending && next !== "edit" && next !== "preview") guard(() => setTab(next));
    else setTab(next);
  }
  return {
    selection,
    preview: previewSelection(content, selection, !!pending),
    folded,
    setFolded,
    setStyle,
    section,
    item,
    following,
    advance,
    pending,
    stale,
    reviewAddition,
    canAdd: !!pending && canAdd(pending) && !stale,
    content,
    tab,
    switchTab,
    selectOnPaper,
    select,
    commit,
    guard,
    patch,
    editBody,
    add,
    cancel,
    markdown,
    setMarkdown,
    focusBody: request.body ? request.index : undefined,
    openPrompt: setPrompt,
    list: {
      sections: doc.content.sections,
      selection,
      toggle,
      move,
      moveItem,
      onAdd: () => guard(() => setPrompt({ kind: "add" })),
    },
    begin,
    change,
    commands: {
      select,
      move: (id: string, to: string) => section && moveItem(section.id, id, to),
      remove,
      rename: () => section && setPrompt({ kind: "name", section, value: section.title }),
      hide: () => section && toggle(section),
    },
    dialogs: prompt
      ? {
          prompt,
          sections: doc.content.sections,
          onCancel: () => setPrompt(undefined),
          add: begin,
          restore: (s: ResumeSection) => {
            setPrompt(undefined);
            toggle(s);
            commit({ sectionId: s.id });
          },
          rename: (title: string, target?: ResumeSection) => {
            if (target) change((c) => updateSection(c, target.id, (s) => ({ ...s, title })));
            else history.change((d) => ({ ...d, title }), false);
            setPrompt(undefined);
          },
          restoreFocus: (event: Event) => {
            const destination = afterDialog.current;
            afterDialog.current = null;
            if (destination) {
              // Radix restores its trigger after the field first mounts. Finish the transfer here.
              event.preventDefault();
              scheduleFieldFocus(destination, true);
              return;
            }
            restoreFocus(event);
          },
        }
      : undefined,
  };
}
