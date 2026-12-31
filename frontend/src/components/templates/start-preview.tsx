"use client";

import { Text } from "@/components/ui/typeset";
import { IconButton } from "@/components/shared/icon-button";
import { motion } from "@/components/motion/presets";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, Eye, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { useScreenLayout } from "@/components/layout/use-screen-layout";
import { BasicInfoEditor } from "@/components/editor/basic-info-editor";
import { SectionFields, SectionActions } from "@/components/editor/section-fields";
import { WritingHeader, EditHistory } from "@/components/editor/writing-controls";
import { Scroller } from "@/components/ui/scroller";
import { moveById } from "@/components/editor/sortable-list";
import { useToast } from "@/components/shared/notifications";
import { prepareDraftAvatar } from "@/lib/storage/avatar";
import { getTemplatePreset } from "@/lib/templates/presets";
import { PaperNavigation, usePaperPages } from "@/components/preview/paper-navigation";
import FadeContent from "@/components/react-bits/FadeContent";
import { SpotlightCard } from "@/components/shared/spotlight-card";
import { PaperFrame, PaperViewport } from "@/components/preview/paper-frame";
import { PaperPreview } from "@/components/preview/paper-preview";
import { PaperViewer } from "@/components/preview/paper-viewer";
import { SectionIcon } from "@/components/editor/section-list";
import { useEditionHistory } from "@/hooks/use-edition-history";
import { blankItem, replaceItem, updateSection, type Selection } from "@/lib/storage/authoring";
import { generateStableId } from "@/lib/storage/local-drafts";
import {
  isRichTextOnlySection,
  type LocalResumeDocument,
  type ResumeSection,
} from "@/lib/contract/contract";
import { writingCanvas, writingColumns } from "@/components/layout/writing-surface";
import { cn } from "@/lib/utils";
import { TemplateSelect } from "./template-select";

const pane = "min-w-0 min-h-0 min-[821px]:h-[clamp(30rem,65svh,42rem)]";
export function StartPreview({
  children,
  doc,
  save,
  onTemplateChange,
  uploading,
  setUploading,
}: {
  children: ReactNode;
  uploading: boolean;
  setUploading: (busy: boolean) => void;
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
  const { viewport: paper, setMetrics, navigation } = usePaperPages(true);
  const toast = useToast();
  const latest = useRef(history);
  useLayoutEffect(() => {
    latest.current = history;
  });
  const upload = useRef(0);
  useEffect(
    () => () => {
      upload.current++;
      setUploading(false);
    },
    [setUploading]
  );
  function updateBasics(patch: Partial<typeof content.basics>) {
    latest.current.change((before) => ({
      ...before,
      content: { ...before.content, basics: { ...before.content.basics, ...patch } },
    }));
  }
  async function uploadPhoto(file: File) {
    const request = ++upload.current;
    setUploading(true);
    try {
      const avatar_url = await prepareDraftAvatar(file);
      if (upload.current === request) updateBasics({ avatar_url });
    } catch (error) {
      if (upload.current === request)
        toast.error("无法更换头像", error instanceof Error ? error.message : "请重新选择图片。");
    } finally {
      if (upload.current === request) setUploading(false);
    }
  }
  const form = useRef<HTMLDivElement>(null);
  const sections = content.sections.filter((s) => s.visible);
  const section = sections.find((s) => s.id === target.sectionId);
  const items = section?.items ?? [];
  const current = items.find((i) => i.id === target.itemId) ?? items[0];
  const itemId = current?.id;
  const rich = section && isRichTextOnlySection(section.type);
  function change(fn: (s: ResumeSection) => ResumeSection, typing = true) {
    history.change(
      (before) => ({ ...before, content: updateSection(before.content, target.sectionId, fn) }),
      typing
    );
  }
  function locate(sectionId: string, itemId?: string) {
    select({ sectionId, itemId });
    requestAnimationFrame(() => {
      const host = form.current;
      if (host) host.scrollTop = 0;
    });
  }
  useEffect(() => {
    const host = paper.current;
    const entry = host?.querySelector<HTMLElement>("[data-selected]");
    if (!entry || !host) return;
    const offset = entry.getBoundingClientRect().top - host.getBoundingClientRect().top;
    if (offset < 0 || offset + entry.getBoundingClientRect().height > host.clientHeight)
      host.scrollBy({ top: offset - 36 });
  }, [target.sectionId, itemId, templateId, paper]);
  const nav = [{ id: "basics", title: "基本信息", type: "basics" as const }, ...sections];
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
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5 min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-2">
          <CardTitle className="truncate">示例稿</CardTitle>
          <CardDescription className="text-xs leading-5">试写不会自动保存</CardDescription>
        </div>
        <div className="order-last flex w-full flex-wrap items-center justify-between gap-2 sm:order-none sm:w-auto">
          <EditHistory trial {...history} />
          <TemplateSelect
            value={templateId}
            onValueChange={onTemplateChange}
            label="示例版式"
            className="w-fit"
          />
        </div>
        <CardAction className="flex items-center gap-2 self-center sm:flex-1 sm:justify-end">
          <PaperViewer title="试写预览" content={content} templateId={templateId}>
            <IconButton variant="ghost" label="放大简历示例">
              <Eye />
            </IconButton>
          </PaperViewer>
          <Button asChild variant="default" className="mobile-control">
            <a href="#download">
              导出 <ArrowDown data-icon="inline-end" />
            </a>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent
        className={cn(
          writingColumns,
          "gap-y-3",
          wide && "min-[821px]:grid-cols-[12rem_minmax(0,1.15fr)_minmax(0,1fr)]"
        )}
      >
        <div className={cn("rounded-lg", wide ? "bg-sidebar" : "col-span-full")}>
          {wide && (
            <div className="text-muted-foreground flex min-h-14 items-center px-4 text-xs font-medium">
              简历章节
            </div>
          )}
          <ToggleGroup
            aria-label="试写章节"
            type="single"
            spacing={1}
            orientation={wide ? "vertical" : "horizontal"}
            value={target.sectionId}
            onValueChange={(id) => {
              if (id) locate(id);
            }}
            className={cn(
              "grid w-full content-start self-stretch",
              wide ? "grid-cols-1 px-2" : "grid-cols-3 sm:grid-cols-6"
            )}
          >
            {nav.map((s) => (
              <ToggleGroupItem
                key={s.id}
                value={s.id}
                className={cn("mobile-control", wide && "justify-start")}
              >
                <SectionIcon type={s.type} dataIcon="inline-start" className="max-[380px]:hidden" />
                {s.title}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className={cn(pane, "flex flex-col max-[820px]:max-h-[65svh] min-[821px]:px-4")}>
          <WritingHeader section={section} trial>
            {section && current && (
              <SectionActions
                section={section}
                item={current}
                commands={{
                  select: ({ sectionId, itemId }) => locate(sectionId, itemId),
                  move: (from, to) => {
                    change((s) => ({ ...s, items: [...moveById(s.items, from, to)] }), false);
                    select({ ...target, itemId: from });
                  },
                  remove: () =>
                    change(
                      (s) => ({ ...s, items: s.items.filter((row) => row.id !== itemId) }),
                      false
                    ),
                }}
              />
            )}
          </WritingHeader>
          <Scroller ref={form} size={16} className="relative min-h-0 flex-1 px-1 pt-2 pb-6">
            {!section ? (
              <BasicInfoEditor
                basics={content.basics}
                portrait={getTemplatePreset(templateId).portrait}
                uploading={uploading}
                onUpload={uploadPhoto}
                onRemoveAvatar={() => {
                  upload.current++;
                  setUploading(false);
                  updateBasics({ avatar_url: "" });
                }}
                onUpdate={updateBasics}
              />
            ) : (
              <>
                <SectionFields
                  key={itemId ?? section.id}
                  section={section}
                  item={current}
                  showLink={false}
                  patch={(fields) => change((s) => replaceItem(s, { ...current, ...fields }))}
                  editBody={(html) =>
                    change((s) =>
                      rich
                        ? { ...s, rich_text_html: html }
                        : replaceItem(s, { ...current, content_html: html })
                    )
                  }
                />
                {!rich && (
                  <Button
                    variant="secondary"
                    className="mobile-control mt-4"
                    aria-label={"添加" + section.title}
                    onClick={() => {
                      const item = blankItem(generateStableId("entry"));
                      change((s) => ({ ...s, items: [...s.items, item] }), false);
                      locate(section.id, item.id);
                      requestAnimationFrame(() =>
                        form.current
                          ?.querySelector<HTMLInputElement>("#entry-title")
                          ?.focus({ preventScroll: true })
                      );
                    }}
                  >
                    <Plus data-icon="inline-start" />
                    {current ? "再加一段" : "添加经历"}
                  </Button>
                )}
              </>
            )}
          </Scroller>
        </div>
        <div className={cn(pane, writingCanvas, "flex flex-col rounded-lg max-[820px]:hidden")}>
          <div className="flex min-h-14 items-center justify-between gap-2 px-4">
            <PaperNavigation {...navigation} />
            <Text as="span" muted size="xs">
              {getTemplatePreset(templateId).name}
            </Text>
          </div>
          <PaperViewport
            ref={paper}
            data-studio-preview=""
            aria-label="试写稿实时预览"
            className="overscroll-auto px-4 pt-1"
          >
            <PaperFrame className="mx-auto">
              <FadeContent {...motion.sample} key={templateId}>
                <PaperPreview
                  interactive
                  linkProfiles={false}
                  onPageMetricsChange={setMetrics}
                  content={content}
                  templateId={templateId}
                  selection={{ sectionId: target.sectionId, itemId, trial: false }}
                  onLocateSection={locate}
                />
              </FadeContent>
            </PaperFrame>
          </PaperViewport>
        </div>
      </CardContent>
      <CardFooter className="flex-wrap justify-between gap-2">{children}</CardFooter>
    </Card>
  );
}
