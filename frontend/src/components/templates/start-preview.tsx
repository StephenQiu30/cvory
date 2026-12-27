"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CalendarDays, Eye, Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldInput } from "@/components/shared/form-controls";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { PaperPreview } from "@/components/preview/paper-preview";
import { PaperViewer } from "@/components/preview/paper-viewer";
import { SectionIcon } from "@/components/editor/section-list";
import { MonthPicker } from "@/components/editor/month-picker";
import { TiptapEditor } from "@/components/editor/tiptap-editor";
import { useEditionHistory } from "@/hooks/use-edition-history";
import {
  blankItem,
  dateIssue,
  entryLabels,
  replaceItem,
  updateSection,
  type Selection,
} from "@/lib/storage/authoring";
import { generateStableId } from "@/lib/storage/local-drafts";
import {
  isRichTextOnlySection,
  type LocalResumeDocument,
  type ResumeSectionItem,
  type ResumeSection,
} from "@/lib/contract/contract";
import { TemplateSelect } from "./template-select";
import styles from "./landing.module.css";

function Period({
  item,
  patch,
}: {
  item: ResumeSectionItem;
  patch: (value: Partial<ResumeSectionItem>) => void;
}) {
  const error = dateIssue(item);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="min-w-0 justify-between px-2 text-xs font-normal"
          aria-label="编辑起止月份"
          aria-invalid={!!error}
        >
          {item.start_month || "开始"} – {item.is_current ? "至今" : item.end_month || "结束"}
          <CalendarDays />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="grid gap-3">
        <MonthPicker
          name="start_month"
          value={item.start_month}
          other={item.is_current ? "" : item.end_month}
          onChange={(start_month) => patch({ start_month })}
        />
        <MonthPicker
          name="end_month"
          value={item.end_month}
          other={item.start_month}
          disabled={item.is_current}
          onChange={(end_month) => patch({ end_month })}
        />
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={item.is_current}
            onCheckedChange={(is_current) => patch({ is_current })}
          />
          至今
        </label>
        {error && <span className="text-destructive text-sm">{error.message}</span>}
      </PopoverContent>
    </Popover>
  );
}

const basicFields = {
  full_name: "姓名",
  target_role: "求职意向",
  phone: "电话",
  email: "邮箱",
  location: "城市",
  website: "个人网站",
} as const;

export function StartPreview({
  doc,
  save,
  onTemplateChange,
}: {
  doc: LocalResumeDocument;
  save: (doc: LocalResumeDocument) => void;
  onTemplateChange: (id: LocalResumeDocument["template_id"]) => void;
}) {
  const { content, template_id: templateId } = doc;
  const history = useEditionHistory(doc, (next) => {
    save(next);
    return true;
  });
  const [target, select] = useState<Selection>({ sectionId: "sec-work" });
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const paper = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const sections = content.sections.filter((s) => s.visible);
  const section = sections.find((s) => s.id === target.sectionId);
  const items = section?.items ?? [];
  const index = Math.max(
    0,
    items.findIndex((i) => i.id === target.itemId)
  );
  const current = items[index];
  const itemId = current?.id;
  const rich = section && isRichTextOnlySection(section.type);
  function change(fn: (s: ResumeSection) => ResumeSection, typing = true) {
    history.change(
      (before) => ({ ...before, content: updateSection(before.content, target.sectionId, fn) }),
      typing
    );
  }
  function move(delta: number) {
    const copy = [...items];
    copy.splice(index, 1);
    copy.splice(index + delta, 0, current);
    change((s) => ({ ...s, items: copy }), false);
    select({ ...target, itemId });
  }
  function locate(sectionId: string, itemId?: string) {
    select({ sectionId, itemId });
    requestAnimationFrame(() => {
      const host = form.current;
      if (host)
        host.scrollTop = itemId
          ? (host.querySelector<HTMLElement>("[data-current]")?.offsetTop ?? 0)
          : 0;
    });
  }
  useEffect(() => {
    const host = paper.current;
    const entry = host?.querySelector<HTMLElement>("[data-selected]");
    if (!entry || !host) return;
    const offset = entry.getBoundingClientRect().top - host.getBoundingClientRect().top;
    if (offset < 0 || offset + entry.getBoundingClientRect().height > host.clientHeight)
      host.scrollTop += offset - 36;
  }, [target.sectionId, itemId, templateId]);
  const nav = [
    ...sections.filter((s) => s.type === "work"),
    { id: "basics", title: "个人信息", type: "basics" as const },
    ...sections.filter((s) => s.type !== "work"),
  ];
  return (
    <div id="examples" data-nosnippet className={styles.frame} role="region" aria-label="试写简历">
      <div className={styles.bar}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="max-w-40 truncate text-sm font-medium">
            {content.basics.full_name || "未命名"} · 示例稿
          </span>
          <span className="text-muted-foreground hidden shrink-0 text-xs xl:inline">
            试写中 · 未保存
          </span>
        </div>
        <div className={styles.tools}>
          <Button
            size="icon-sm"
            variant="ghost"
            title="撤销"
            aria-label="撤销"
            disabled={!history.canUndo}
            onClick={() => history.step(false)}
          >
            <Undo2 />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            title="重做"
            aria-label="重做"
            disabled={!history.canRedo}
            onClick={() => history.step(true)}
          >
            <Redo2 />
          </Button>
          <TemplateSelect
            value={templateId}
            onValueChange={onTemplateChange}
            label="示例版式"
            className="w-fit border-0 bg-transparent shadow-none"
          />
          <div ref={setToolbar} className={rich || current ? styles.formatSlot : undefined} />
        </div>
        <div className="flex items-center gap-2">
          <PaperViewer title="试写预览" content={content} templateId={templateId}>
            <Button variant="outline" size="icon" aria-label="放大简历示例" title="放大简历示例">
              <Eye />
            </Button>
          </PaperViewer>
          <Button asChild variant="outline">
            <a href="#download">
              导出 <ArrowDown />
            </a>
          </Button>
        </div>
      </div>
      <div className={styles.workspace}>
        <nav aria-label="试写章节" className={styles.nav}>
          {nav.map((s) => (
            <Button
              key={s.id}
              variant="ghost"
              aria-pressed={s.id === target.sectionId}
              onClick={() => locate(s.id)}
            >
              <SectionIcon type={s.type} />
              {s.title}
            </Button>
          ))}
        </nav>
        <div ref={form} className={styles.form}>
          <div className="mb-4 flex min-h-8 items-center gap-1">
            <h2 className="mr-auto text-lg font-semibold">{section?.title ?? "个人信息"}</h2>
            {current && (
              <>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="上移这条经历"
                  title="上移这条经历"
                  disabled={!index}
                  onClick={() => move(-1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="下移这条经历"
                  title="下移这条经历"
                  disabled={index === items.length - 1}
                  onClick={() => move(1)}
                >
                  <ArrowDown />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="删除这条经历"
                  title="删除这条经历"
                  onClick={() =>
                    change((s) => ({ ...s, items: items.filter((i) => i !== current) }), false)
                  }
                >
                  <Trash2 />
                </Button>
              </>
            )}
          </div>
          {!section ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {(Object.keys(basicFields) as (keyof typeof basicFields)[]).map((key) => (
                <label key={key} className="grid gap-2 text-sm">
                  {basicFields[key]}
                  <FieldInput
                    value={content.basics[key]}
                    onChange={(e) =>
                      history.change((before) => ({
                        ...before,
                        content: {
                          ...content,
                          basics: { ...content.basics, [key]: e.target.value },
                        },
                      }))
                    }
                  />
                </label>
              ))}
            </div>
          ) : rich ? (
            <TiptapEditor
              key={section.id}
              toolbarHost={toolbar}
              ariaLabel={section.title}
              value={section.rich_text_html}
              onChange={(rich_text_html) => change((s) => ({ ...s, rich_text_html }))}
            />
          ) : (
            <>
              {items.map((item, i) => {
                const labels = entryLabels(section.type);
                function patch(fields: Partial<ResumeSectionItem>) {
                  change((s) => replaceItem(s, { ...item, ...fields }));
                }
                return (
                  <div
                    key={item.id}
                    data-current={i === index || undefined}
                    className={styles.entry}
                    onFocusCapture={() => {
                      if (i !== index) select({ ...target, itemId: item.id });
                    }}
                  >
                    <div className={styles.fields}>
                      <FieldInput
                        aria-label={labels[0]}
                        placeholder={labels[0]}
                        value={item.title}
                        onChange={(e) => patch({ title: e.target.value })}
                      />
                      <FieldInput
                        aria-label={labels[1]}
                        placeholder={labels[1]}
                        value={item.subtitle}
                        onChange={(e) => patch({ subtitle: e.target.value })}
                      />
                      <Period item={item} patch={patch} />
                    </div>
                    <TiptapEditor
                      toolbarHost={i === index ? toolbar : null}
                      ariaLabel={labels[2] + (i + 1)}
                      value={item.content_html}
                      onChange={(content_html) => patch({ content_html })}
                    />
                  </div>
                );
              })}
              <Button
                variant="outline"
                onClick={() => {
                  const item = blankItem(generateStableId("entry"));
                  change((s) => ({ ...s, items: [...items, item] }), false);
                  locate(section.id, item.id);
                  requestAnimationFrame(() =>
                    form.current
                      ?.querySelector<HTMLInputElement>("[data-current] input")
                      ?.focus({ preventScroll: true })
                  );
                }}
              >
                <Plus />
                添加{section.title}
              </Button>
            </>
          )}
        </div>
        <div ref={paper} className={styles.paper}>
          <PaperPreview
            interactive
            content={content}
            templateId={templateId}
            selection={{ sectionId: target.sectionId, itemId, trial: false }}
            onLocateSection={locate}
          />
        </div>
      </div>
    </div>
  );
}
