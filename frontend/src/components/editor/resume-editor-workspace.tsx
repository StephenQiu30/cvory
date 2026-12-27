"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { SectionHeading } from "@/components/layout/headings";
import { StatusAlert } from "@/components/shared/feedback";
import type { ExportFormat } from "@/components/export/resume-export-button";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EditorLayout, useEditorLayout } from "@/components/layout/editor-layout";
import { type LocalResumeDocument, type ResumeSection } from "@/lib/contract/contract";
import { getTemplatePreset } from "@/lib/templates/presets";
import { editableSample, emptyPaperExample, type Example } from "@/lib/templates/samples";
import {
  applyMarkdownToResume,
  copyDraftTitle,
  createLocalDraft,
  getLocalDraftById,
  resumeToMarkdown,
} from "@/lib/storage/local-drafts";
import { sameRevision, type Selection } from "@/lib/storage/authoring";
import { BasicInfoEditor } from "./basic-info-editor";
import { EditorToolbar } from "./editor-toolbar";
import { PaperCanvas } from "./paper-canvas";
import { PrintReview } from "./print-review";
import { SectionFields, SectionActions } from "./section-fields";
import { SectionNavigation, AdditionActions } from "./section-navigation";
import { SectionForms } from "./section-forms";
import { SectionList } from "./section-list";
import { StructureDialogs } from "./structure-dialogs";
import { TemplateTrial } from "./template-trial";
import { MobileSectionPreview } from "./mobile-section-preview";
import { MobileTypography } from "./mobile-typography";
import type { UpdateStyle } from "./typography-controls";
import { useEditorDocument } from "./use-editor-document";
import { useAuthoring } from "./use-authoring";

type Screen = "edit" | "trial" | "proof" | "fit" | "proof-fit";
export function ResumeEditorWorkspace({
  doc: stored,
  openShare = false,
}: {
  doc: LocalResumeDocument;
  openShare?: boolean;
}) {
  const router = useRouter();
  const state = useEditorDocument(stored, openShare);
  const { doc, history, notice, setNotice, unsaved } = state;
  const editor = useAuthoring(state);
  const { section, item, pending, selection, tab, markdown, guard, openPrompt } = editor;
  const layout = useEditorLayout();
  const mobile = layout === "mobile";
  const [excerpt, setExcerpt] = useState(true);
  const [lowViewport, setLowViewport] = useState(false);
  const compactHeight = mobile && lowViewport;
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [fileName, setFileName] = useState<string>();
  const [screen, setScreen] = useState<Screen>("edit");
  const returnScreen = screen === "proof-fit" ? "proof" : "edit";
  const [focusMode, setFocusMode] = useState(false);
  const [full, setFull] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [kind] = useState<Example | undefined>(() => {
    try {
      const value = sessionStorage.getItem("cvory:example:" + doc.id);
      if (value === "graduate" || value === "career") return value;
    } catch {
      /* Optional demo controls. */
    }
  });
  const rail = layout === "wide" ? !collapsed : drawer;
  const baseline = useRef<readonly ResumeSection[]>([]);
  const container = useRef<HTMLDivElement>(null);
  const template = getTemplatePreset(doc.template_id);
  const settings = doc.content.style_overrides;
  const [showExample, setShowExample] = useState(true);
  // Example copy is a view of an untouched outline. It never enters the editable document.
  const example =
    !editor.preview && (!pending || pending.untouched) && markdown === null
      ? emptyPaperExample(doc.content)
      : undefined;
  useEffect(() => {
    if ((!pending || pending.untouched) && !unsaved) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending, unsaved]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!mobile || !viewport) return;
    const el = container.current;
    const resize = () => {
      if (!el || viewport.scale !== 1) return;
      el.style.height = viewport.height + "px";
      setLowViewport(viewport.height < 540);
      if (document.activeElement instanceof HTMLElement && el.contains(document.activeElement)) {
        document.activeElement.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    };
    resize();
    viewport.addEventListener("resize", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      el?.style.removeProperty("height");
    };
  }, [mobile]);

  function toggleFocus() {
    setFocusMode(!focusMode);
    requestAnimationFrame(() => {
      const target =
        document.getElementById("paper-focus-mode") ?? document.getElementById("main-content");
      target?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    if (!focusMode) return;
    // The paper can receive a click on a non-focusable margin.
    function leave(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing || event.target !== document.body) return;
      setFocusMode(false);
      requestAnimationFrame(() =>
        document.getElementById("paper-focus-mode")?.focus({ preventScroll: true })
      );
    }
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [focusMode]);

  function navigate(screen: Screen) {
    setDrawer(false);
    setFocusMode(false);
    setScreen(screen);
    requestAnimationFrame(() =>
      document.getElementById("main-content")?.focus({ preventScroll: true })
    );
  }
  function openTrial(fit = false) {
    guard(() => navigate(fit ? (screen === "proof" ? "proof-fit" : "fit") : "trial"));
  }
  function select(target: Selection) {
    setDrawer(false);
    editor.select(target);
  }
  function undo(forward: boolean) {
    if (pending) return;
    history.step(forward);
    editor.setFeedback(undefined);
    editor.setMarkdown(null);
    setNotice(null);
  }
  function back() {
    guard(() => {
      if (unsaved)
        openPrompt({
          kind: "confirm",
          title: "离开未保存的简历？",
          description: "当前修改未写入本机。请先备份 JSON，或返回重试。",
          action: "放弃并离开",
          destructive: true,
          proceed: () => router.push("/resumes"),
        });
      else router.push("/resumes");
    });
  }
  function copy() {
    try {
      const next = createLocalDraft(
        doc.template_id,
        copyDraftTitle(doc.title),
        structuredClone(doc.content)
      );
      router.push("/resume/" + next.id);
    } catch {
      setNotice("本机空间不足，未能创建副本。");
    }
  }
  async function resetSample(example: Example) {
    try {
      const sample = await editableSample(example);
      const live = getLocalDraftById(doc.id);
      if (!live || !sameRevision(live, doc)) {
        setNotice("简历已修改，未重置示例。");
        return;
      }
      editor.change(() => sample);
      editor.commit({ sectionId: "basics" });
    } catch {
      setNotice("示例未能加载，请重试。");
    }
  }
  function toggleMarkdown() {
    guard(() => {
      if (markdown === null) {
        baseline.current = doc.content.sections;
        editor.setMarkdown(resumeToMarkdown(doc));
        editor.switchTab("edit");
      } else editor.setMarkdown(null);
    });
  }
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    if (
      e.nativeEvent.isComposing ||
      !(e.target instanceof HTMLElement) ||
      e.target.closest('[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]')
    )
      return;
    if (e.key === "Escape") {
      if (focusMode) {
        e.preventDefault();
        toggleFocus();
      } else if (screen !== "edit") {
        e.preventDefault();
        navigate(returnScreen);
      }
      return;
    }
    if (
      (e.metaKey || e.ctrlKey) &&
      e.key.toLowerCase() === "z" &&
      !pending &&
      screen === "edit" &&
      !focusMode
    ) {
      e.preventDefault();
      e.stopPropagation();
      undo(e.shiftKey);
    }
  }
  const { setStyle } = editor;
  const updateStyle: UpdateStyle = (key, value) => setStyle({ ...settings, [key]: value });
  const resetStyle = () => setStyle({});
  const message =
    unsaved || notice ? (
      <StatusAlert
        onDismiss={unsaved ? undefined : () => setNotice(null)}
        actions={
          unsaved && (
            <>
              <Button size="sm" variant="outline" onClick={state.retry}>
                重试保存
              </Button>
              <Button size="sm" onClick={state.backup}>
                备份 JSON
              </Button>
            </>
          )
        }
      >
        {unsaved ? "修改未保存，请保留此页。" + (notice ?? "请检查本机空间。") : notice}
      </StatusAlert>
    ) : null;
  function preview() {
    if (mobile) {
      setFull(true);
      editor.switchTab("preview");
    } else toggleFocus();
  }
  const sectionActions = !pending && markdown === null && (
    <SectionNavigation editor={editor} onPreview={preview} />
  );
  const additionActions = pending && (
    <AdditionActions editor={editor} compactHeight={compactHeight} />
  );
  const tools =
    markdown !== null ? (
      <Button variant="outline" size="sm" className="ml-auto" onClick={toggleMarkdown}>
        返回表单
      </Button>
    ) : pending?.untouched && !pending.section.items.length && editor.following ? (
      <Button
        variant="ghost"
        className="ml-auto max-[821px]:min-h-11"
        title={"继续填写" + editor.following.title}
        onClick={editor.advance}
      >
        跳过本章
        <ArrowRight data-icon="inline-end" />
      </Button>
    ) : (
      section &&
      !pending && <SectionActions section={section} item={item} commands={editor.commands} />
    );
  const fields =
    markdown !== null ? (
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground text-sm">用 # 写姓名，## 写章节，### 写经历标题。</p>
        <Textarea
          aria-label="Markdown 简历内容"
          value={markdown}
          className="min-h-[60dvh]"
          onChange={(event) => {
            const text = event.target.value;
            editor.setMarkdown(text);
            history.change((prev) => applyMarkdownToResume(prev, text, baseline.current));
          }}
        />
      </div>
    ) : section ? (
      <SectionFields
        key={JSON.stringify([section.id, item?.id])}
        section={section}
        item={item}
        focusBody={editor.focusBody}
        showLink={selection.field === "link"}
        patch={editor.patch}
        editBody={editor.editBody}
      />
    ) : (
      <BasicInfoEditor portrait={template.portrait} {...state.profile} />
    );
  const edit =
    !mobile && markdown === null ? (
      <section
        aria-label="简历填写区"
        className="bg-background mb-3 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border xl:mb-5"
      >
        <SectionForms editor={editor} tools={tools}>
          <div className="px-4 pt-2 pb-2 xl:px-6 @min-[35rem]/form:py-4">{fields}</div>
          {sectionActions}
          {additionActions}
        </SectionForms>
      </section>
    ) : (
      <section
        aria-label="简历填写区"
        className={
          mobile
            ? "bg-background mx-auto flex min-h-0 w-full max-w-xl min-w-0 flex-1 flex-col"
            : "bg-background mb-5 flex min-h-0 min-w-0 flex-col rounded-xl border"
        }
      >
        <div
          className={
            "flex shrink-0 items-center gap-1 px-5 " + (compactHeight ? "min-h-10" : "min-h-14")
          }
        >
          <SectionHeading className="min-w-0 truncate">
            {markdown !== null ? "Markdown" : (section?.title ?? "基本信息")}
          </SectionHeading>
          {mobile && !compactHeight && markdown === null && (
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="实时预览"
              aria-pressed={excerpt}
              title={excerpt ? "收起实时预览" : "展开实时预览"}
              onClick={() => setExcerpt(!excerpt)}
            >
              {excerpt ? <Eye /> : <EyeOff />}
            </Button>
          )}
          {tools}
        </div>
        {mobile && !compactHeight && excerpt && editor.preview && markdown === null && (
          <MobileSectionPreview
            content={editor.content}
            templateId={doc.template_id}
            selection={editor.preview}
            onPreview={() => editor.switchTab("preview")}
          />
        )}
        <div
          id="editor-fields"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-8"
        >
          {fields}
          {compactHeight && sectionActions}
        </div>
        {!compactHeight && sectionActions}
        {additionActions}
      </section>
    );
  return (
    <div
      ref={container}
      onKeyDownCapture={keys}
      onFocusCapture={state.rememberTrigger}
      onBlurCapture={history.endGroup}
      className="flex h-dvh min-h-0 flex-col overflow-hidden"
    >
      {screen === "trial" || screen === "fit" || screen === "proof-fit" ? (
        <TemplateTrial
          doc={doc}
          fit={screen !== "trial"}
          onCancel={() => navigate(returnScreen)}
          onApply={(template_id, style_overrides) => {
            history.change(
              (prev) => ({ ...prev, template_id, content: { ...prev.content, style_overrides } }),
              false
            );
            if (screen === "trial") {
              if (mobile) editor.switchTab("preview");
              editor.setFeedback(`已应用「${getTemplatePreset(template_id).name}」。`);
            }
            navigate(returnScreen);
          }}
        />
      ) : screen === "proof" ? (
        <PrintReview
          doc={doc}
          format={format}
          fileName={fileName}
          setFileName={setFileName}
          setFormat={setFormat}
          onClose={() => navigate("edit")}
          onFix={(target) => {
            navigate("edit");
            select(target);
          }}
          onTrial={() => openTrial(true)}
        />
      ) : (
        <EditorLayout
          layout={layout}
          rail={rail}
          setRail={setDrawer}
          focusMode={focusMode}
          tab={tab}
          onTabChange={editor.switchTab}
          toolbar={
            <EditorToolbar
              state={state}
              editor={editor}
              onBack={back}
              onOpenSections={
                !mobile && !rail
                  ? () => (layout === "wide" ? setCollapsed(false) : setDrawer(true))
                  : undefined
              }
              onTrial={() => openTrial()}
              onExport={() => guard(() => navigate("proof"))}
              undo={undo}
              onMarkdown={toggleMarkdown}
              copy={copy}
              reset={
                kind
                  ? () =>
                      openPrompt({
                        kind: "confirm",
                        action: "重置示例",
                        title: "恢复初始示例？",
                        description: "将用示例替换本稿内容，不会改动其他简历。",
                        proceed: () => void resetSample(kind),
                      })
                  : undefined
              }
            />
          }
          notice={message}
          sections={
            <SectionList
              {...editor.list}
              template={template.name}
              onSelect={select}
              onCollapse={layout === "wide" ? () => setCollapsed(true) : undefined}
              onTrial={() => openTrial()}
              onAdd={() => {
                setDrawer(false);
                editor.list.onAdd();
              }}
            />
          }
          edit={edit}
          preview={
            <PaperCanvas
              content={editor.content}
              example={example}
              showExample={showExample}
              onToggleExample={() => setShowExample(!showExample)}
              templateId={doc.template_id}
              selection={editor.preview}
              locate={select}
              compact={mobile}
              focusMode={focusMode}
              toggleFocus={toggleFocus}
              adding={!!pending}
              onUpdate={updateStyle}
              onReset={resetStyle}
              onFit={() => openTrial(true)}
              full={full}
              toggleFull={() => setFull(!full)}
              footer={mobile ? additionActions : undefined}
            />
          }
          style={
            <MobileTypography
              doc={doc}
              example={showExample ? example : undefined}
              onPreview={preview}
              onTrial={openTrial}
              onUpdate={updateStyle}
              onReset={resetStyle}
            />
          }
        />
      )}
      {state.dialogs}
      {editor.dialogs && <StructureDialogs key={editor.dialogs.prompt.kind} {...editor.dialogs} />}
    </div>
  );
}
