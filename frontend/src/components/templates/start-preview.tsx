"use client";

import { IconButton } from "@/components/shared/icon-button";
import { motion } from "@/components/motion/presets";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, CalendarDays, Eye, Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  CardAction,
} from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Field, FieldGroup, FieldLabel, FieldError } from "@/components/ui/field";
import { SectionHeading } from "@/components/layout/headings";
import { useScreenLayout } from "@/components/layout/use-screen-layout";
import { FieldInput, LabeledInput } from "@/components/shared/form-controls";
import FadeContent from "@/components/react-bits/FadeContent";
import { SpotlightCard } from "@/components/shared/spotlight-card";
import { PaperFrame, PaperViewport } from "@/components/preview/paper-frame";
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
import { paperSurface, writingColumns } from "@/components/layout/writing-surface";
import { cn } from "@/lib/utils";
import { TemplateSelect } from "./template-select";

const pane = "min-w-0 min-[821px]:h-[clamp(24rem,55svh,36rem)]";

function Period({
  item,
  patch,
}: {
  item: ResumeSectionItem;
  patch: (value: Partial<ResumeSectionItem>) => void;
}) {
  const error = dateIssue(item);
  const id = useId();
  return (
    <Field
      className="col-span-full min-w-0 @min-[27rem]/entry:col-span-1"
      data-invalid={!!error || undefined}
    >
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="mobile-control min-w-0 justify-between"
            aria-label="编辑起止月份"
            aria-invalid={!!error}
          >
            <span className="truncate tabular-nums">
              {item.start_month || "开始"} – {item.is_current ? "至今" : item.end_month || "结束"}
            </span>
            <CalendarDays data-icon="inline-end" />
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label="编辑起止月份">
          <FieldGroup>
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
            <Field orientation="horizontal">
              <Switch
                id={id}
                checked={item.is_current}
                onCheckedChange={(is_current) => patch({ is_current })}
              />
              <FieldLabel htmlFor={id}>至今</FieldLabel>
            </Field>
            {error && <FieldError>{error.message}</FieldError>}
          </FieldGroup>
        </PopoverContent>
      </Popover>
    </Field>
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
  children,
  doc,
  save,
  onTemplateChange,
}: {
  children: ReactNode;
  doc: LocalResumeDocument;
  save: (doc: LocalResumeDocument) => void;
  onTemplateChange: (id: LocalResumeDocument["template_id"]) => void;
}) {
  const { content, template_id: templateId } = doc;
  const wide = useScreenLayout() === "wide";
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
    <Card
      id="examples"
      size="sm"
      data-nosnippet
      className="relative isolate scroll-mt-20"
      role="region"
      aria-label="试写简历"
    >
      <SpotlightCard />
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <CardTitle className="truncate">示例稿</CardTitle>
          <CardDescription className="shrink-0 max-sm:sr-only">试写不保存</CardDescription>
        </div>
        <div className="order-last flex w-full flex-wrap items-center justify-center gap-2 lg:order-none lg:w-auto">
          <ButtonGroup aria-label="编辑历史">
            <IconButton
              compact
              size="icon-sm"
              label="撤销"
              disabled={!history.canUndo}
              onClick={() => history.step(false)}
            >
              <Undo2 />
            </IconButton>
            <IconButton
              compact
              size="icon-sm"
              label="重做"
              disabled={!history.canRedo}
              onClick={() => history.step(true)}
            >
              <Redo2 />
            </IconButton>
          </ButtonGroup>
          <TemplateSelect
            value={templateId}
            onValueChange={onTemplateChange}
            label="示例版式"
            className="w-fit"
          />
          <div ref={setToolbar} className={cn((rich || current) && "min-h-7 w-72 max-w-full")} />
        </div>
        <CardAction className="flex items-center gap-2 self-center lg:flex-1 lg:justify-end">
          <ButtonGroup aria-label="预览与导出">
            <PaperViewer title="试写预览" content={content} templateId={templateId}>
              <IconButton variant="outline" label="放大简历示例">
                <Eye />
              </IconButton>
            </PaperViewer>
            <Button asChild variant="outline" className="mobile-control">
              <a href="#download">
                导出 <ArrowDown data-icon="inline-end" />
              </a>
            </Button>
          </ButtonGroup>
        </CardAction>
      </CardHeader>
      <CardContent
        className={cn(
          writingColumns,
          "min-[1081px]:grid-cols-[10rem_minmax(0,1.15fr)_minmax(0,1fr)]"
        )}
      >
        <ToggleGroup
          aria-label="试写章节"
          type="single"
          spacing={1}
          orientation={wide ? "vertical" : "horizontal"}
          value={target.sectionId}
          onValueChange={(id) => {
            if (id) locate(id);
          }}
          className="grid w-full grid-cols-3 self-start max-[1081px]:col-span-full min-[640px]:max-[1081px]:grid-cols-6 min-[1081px]:grid-cols-1"
        >
          {nav.map((s) => (
            <ToggleGroupItem
              key={s.id}
              value={s.id}
              className="mobile-control min-[1081px]:justify-start"
            >
              <SectionIcon type={s.type} dataIcon="inline-start" className="max-[380px]:hidden" />
              {s.title}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div
          ref={form}
          className={cn(pane, "relative overflow-auto px-1 pb-2 max-[821px]:max-h-[55svh]")}
        >
          <div className="mb-3 flex min-h-8 items-center gap-1">
            <SectionHeading
              size="compact"
              key={target.sectionId}
              className="mr-auto"
              data-trial-heading=""
            >
              {section?.title ?? "个人信息"}
            </SectionHeading>
            {current && (
              <>
                <IconButton
                  compact
                  size="icon-sm"
                  label="上移这条经历"
                  disabled={!index}
                  onClick={() => move(-1)}
                >
                  <ArrowUp />
                </IconButton>
                <IconButton
                  compact
                  size="icon-sm"
                  label="下移这条经历"
                  disabled={index === items.length - 1}
                  onClick={() => move(1)}
                >
                  <ArrowDown />
                </IconButton>
                <IconButton
                  compact
                  size="icon-sm"
                  label="删除这条经历"
                  onClick={() =>
                    change((s) => ({ ...s, items: items.filter((i) => i !== current) }), false)
                  }
                >
                  <Trash2 />
                </IconButton>
              </>
            )}
          </div>
          {!section ? (
            <FieldGroup className="grid sm:grid-cols-2">
              {(Object.keys(basicFields) as (keyof typeof basicFields)[]).map((key) => (
                <LabeledInput
                  key={key}
                  label={basicFields[key]}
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
              ))}
            </FieldGroup>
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
                    className="@container/entry mb-5"
                    onFocusCapture={() => {
                      if (i !== index) select({ ...target, itemId: item.id });
                    }}
                  >
                    <FieldGroup className="grid grid-cols-2 gap-2 @min-[27rem]/entry:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_11rem]">
                      <Field className="min-w-0">
                        <FieldInput
                          aria-label={labels[0]}
                          placeholder={labels[0]}
                          value={item.title}
                          onChange={(e) => patch({ title: e.target.value })}
                        />
                      </Field>
                      <Field className="min-w-0">
                        <FieldInput
                          aria-label={labels[1]}
                          placeholder={labels[1]}
                          value={item.subtitle}
                          onChange={(e) => patch({ subtitle: e.target.value })}
                        />
                      </Field>
                      <Period item={item} patch={patch} />
                      <Field className="col-span-full min-w-0">
                        <TiptapEditor
                          toolbarHost={i === index ? toolbar : null}
                          ariaLabel={labels[2] + (i + 1)}
                          value={item.content_html}
                          onChange={(content_html) => patch({ content_html })}
                        />
                      </Field>
                    </FieldGroup>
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
                <Plus data-icon="inline-start" />
                添加{section.title}
              </Button>
            </>
          )}
        </div>
        <PaperViewport
          ref={paper}
          data-studio-preview=""
          aria-label="试写稿实时预览"
          className={cn(pane, paperSurface, "overscroll-auto p-3 max-[821px]:hidden")}
        >
          <PaperFrame className="[&_[data-selected]]:bg-current/5">
            <FadeContent {...motion.sample} key={templateId}>
              <PaperPreview
                interactive
                content={content}
                templateId={templateId}
                selection={{ sectionId: target.sectionId, itemId, trial: false }}
                onLocateSection={locate}
              />
            </FadeContent>
          </PaperFrame>
        </PaperViewport>
      </CardContent>
      <CardFooter className="flex-wrap justify-between gap-2">{children}</CardFooter>
    </Card>
  );
}
