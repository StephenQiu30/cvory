"use client";

import { Text } from "@/components/ui/typeset";
import { withDraftWrite } from "@/lib/storage/draft-cache";
import { StatusAlert } from "@/components/shared/feedback";
import { IconButton } from "@/components/shared/icon-button";
import { motion } from "@/components/motion/presets";
import AnimatedContent from "@/components/react-bits/AnimatedContent";
import FadeContent from "@/components/react-bits/FadeContent";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { SectionHeading } from "@/components/layout/headings";
import type { ExportFormat } from "@/components/export/resume-export-button";
import { ArrowRight, Eye, EyeOff, ArrowLeft, RotateCcw, LayoutTemplate } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EditorLayout, useEditorLayout } from "@/components/layout/editor-layout";
import {
  type LocalResumeDocument,
  type ResumeContent,
  type ResumeSection,
} from "@/lib/contract/contract";
import {
  getTemplatePreset,
  hasStyleOverrides,
  resolveEffectiveStyle,
} from "@/lib/templates/presets";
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
import { EditorAssistant } from "./editor-assistant";
import { EditorImportDialog } from "./editor-import-dialog";
import { usePagePosition } from "@/components/preview/paper-navigation";
import { PaperCorrection } from "./paper-correction";
import { PaperCanvas } from "./paper-canvas";
import { PrintReview } from "./print-review";
import { SectionFields, SectionActions } from "./section-fields";
import { SectionNavigation, AdditionActions } from "./section-navigation";
import { SectionForms } from "./section-forms";
import { WritingHeader } from "./writing-controls";
import { SectionList } from "./section-list";
import { StructureDialogs } from "./structure-dialogs";
import { TemplateTrial } from "./template-trial";
import { MobileSectionPreview } from "./mobile-section-preview";
import { MobileTypography } from "./mobile-typography";
import { TypographyControls, type UpdateStyle } from "./typography-controls";
import { useEditorDocument } from "./use-editor-document";
import { useAuthoring } from "./use-authoring";

// A new choice (including reopening the assistant) wins over delayed focus.
function focusAfterTransition(id: string) {
  const origin = document.activeElement;
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active && active !== document.body && active !== origin) return;
    const target = document.getElementById(id) ?? document.getElementById("main-content");
    target?.focus({ preventScroll: true });
  });
}

type Screen = "edit" | "trial" | "proof" | "fit" | "proof-fit";
export function ResumeEditorWorkspace({
  doc: stored,
  openShare = false,
  onRefresh,
}: {
  doc: LocalResumeDocument;
  openShare?: boolean;
  onRefresh?: () => void;
}) {
  const router = useRouter();
  const state = useEditorDocument(stored, openShare);
  const { doc, history, toast, unsaved } = state;
  const editor = useAuthoring(state);
  const { section, item, pending, selection, tab, markdown, guard, openPrompt } = editor;
  const layout = useEditorLayout();
  const mobile = layout === "mobile";
  const [excerpt, setExcerpt] = useState(false);
  const [panel, setPanel] = useState(false);
  const showStyle = panel && !mobile;
  function toggleStyle() {
    setPanel(!showStyle);
    focusAfterTransition(showStyle ? "style-trigger" : "return-to-edit");
  }
  const [lowViewport, setLowViewport] = useState(false);
  const compactHeight = mobile && lowViewport;
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [fileName, setFileName] = useState<string>();
  const [screen, setScreen] = useState<Screen>("edit");
  const [importBase, setImportBase] = useState<LocalResumeDocument | null>(null);
  const importTrigger = useRef<HTMLElement | null>(null);
  const returnScreen = screen === "proof-fit" ? "proof" : "edit";
  const [focusMode, setFocusMode] = useState(false);
  const [full, setFull] = useState(false);
  const pagePosition = usePagePosition(selection.sectionId, selection.itemId);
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
  const [markdownGeneration, setMarkdownGeneration] = useState(history.generation);
  const staleMarkdown = markdownGeneration !== history.generation;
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
    focusAfterTransition("paper-focus-mode");
  }
  useEffect(() => {
    if (!focusMode) return;
    // The paper can receive a click on a non-focusable margin.
    function leave(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing || event.target !== document.body) return;
      setFocusMode(false);
      focusAfterTransition("paper-focus-mode");
    }
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [focusMode]);

  function navigate(screen: Screen) {
    setDrawer(false);
    setFocusMode(false);
    setScreen(screen);
    focusAfterTransition("main-content");
  }
  function openTrial(fit = false) {
    guard(() => navigate(fit ? (screen === "proof" ? "proof-fit" : "fit") : "trial"));
  }
  function select(target: Selection) {
    setPanel(false);
    setDrawer(false);
    editor.select(target);
  }
  function undo(forward: boolean) {
    if (pending) return;
    history.step(forward);
    editor.setMarkdown(null);
    toast.dismiss();
  }
  function back() {
    guard(() => {
      if (unsaved)
        openPrompt({
          kind: "confirm",
          title: "离开未保存的简历？",
          description: "当前修改未写入本机。请返回重试，离开将丢失未保存的修改。",
          action: "放弃并离开",
          destructive: true,
          proceed: () => router.push("/resumes"),
        });
      else router.push("/resumes");
    });
  }
  async function copy() {
    try {
      const next = await withDraftWrite(() =>
        createLocalDraft(doc.template_id, copyDraftTitle(doc.title), structuredClone(doc.content))
      );
      router.push("/resume/" + next.id);
    } catch {
      toast.error("未能创建副本", "请检查本机剩余空间。");
    }
  }
  async function resetSample(example: Example) {
    try {
      const sample = await editableSample(example);
      const live = getLocalDraftById(doc.id);
      if (!live || !sameRevision(live, doc)) {
        toast.info("简历已修改，未重置示例。");
        return;
      }
      editor.change(() => sample);
      setPanel(false);
      editor.commit({ sectionId: "basics" });
    } catch {
      toast.error("示例未能加载", "请检查网络后重试。");
    }
  }
  function readMarkdown() {
    setMarkdownGeneration(history.generation);
    baseline.current = doc.content.sections;
    editor.setMarkdown(resumeToMarkdown(doc));
    editor.switchTab("edit");
  }
  function toggleMarkdown() {
    setPanel(false);
    guard(() => {
      if (markdown === null) {
        readMarkdown();
      } else editor.setMarkdown(null);
    });
  }
  function openImport(trigger: HTMLElement | null) {
    guard(() => {
      if (unsaved) {
        toast.error("请先保存当前修改", "重试保存后再导入简历。");
        return;
      }
      importTrigger.current = trigger;
      setImportBase(doc);
    });
  }
  function applyImport(content: ResumeContent) {
    const live = getLocalDraftById(doc.id);
    if (
      !importBase ||
      unsaved ||
      !live ||
      !sameRevision(importBase, doc) ||
      !sameRevision(importBase, live)
    )
      return false;
    if (!history.change((prev) => ({ ...prev, content }), false, "导入替换前")) return false;
    setPanel(false);
    editor.commit({ sectionId: "basics" });
    if (mobile) editor.switchTab("edit");
    toast.success("已应用导入内容，可撤销。");
    return true;
  }
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    if (
      e.nativeEvent.isComposing ||
      !(e.target instanceof HTMLElement) ||
      e.target.closest("[data-assistant]") ||
      (e.target.closest('[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]') &&
        !e.target.closest("#paper-correction"))
    )
      return;
    if (e.key === "Escape") {
      if (e.target.closest("#paper-correction")) return;
      if (!focusMode && screen === "edit" && showStyle) {
        e.preventDefault();
        toggleStyle();
        return;
      }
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
    <AnimatedContent {...motion.panel} className="shrink-0">
      <AdditionActions editor={editor} compactHeight={compactHeight} />
    </AnimatedContent>
  );
  const tools =
    markdown !== null ? (
      <Button variant="outline" size="sm" className="ml-auto" onClick={toggleMarkdown}>
        返回表单
      </Button>
    ) : pending?.untouched && !pending.section.items.length && editor.following ? (
      <Button
        variant="ghost"
        className="mobile-control ml-auto"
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
  const contentFields =
    markdown !== null ? (
      <div className="flex flex-col gap-3">
        {staleMarkdown && (
          <>
            <StatusAlert
              title="稿件已在其他位置更新"
              description="旧 Markdown 已设为只读，可先复制需要保留的文字，再载入最新稿。"
            />
            <Button variant="outline" onClick={readMarkdown}>
              载入最新稿
            </Button>
          </>
        )}
        <Textarea
          aria-label="Markdown 简历内容"
          placeholder="# 姓名&#10;&#10;## 工作经历&#10;### 公司 | 职位 | 2023-03 - 至今"
          value={markdown}
          readOnly={staleMarkdown}
          className="min-h-[60dvh]"
          onChange={(event) => {
            if (staleMarkdown) return;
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
  // Keep the form mounted when typing, changing focus or updating the preview.
  const fields = (
    <FadeContent
      {...motion.feedback}
      replayKey={
        markdown !== null ? "markdown" : JSON.stringify([selection.sectionId, selection.itemId])
      }
    >
      {contentFields}
    </FadeContent>
  );
  const edit =
    !mobile && markdown === null ? (
      <SectionForms editor={editor} tools={tools}>
        <div className="px-4 py-3">{fields}</div>
        {sectionActions}
        {additionActions}
      </SectionForms>
    ) : (
      <section
        aria-label={mobile ? "简历填写区" : undefined}
        className="mx-auto flex min-h-0 w-full min-w-0 flex-1 flex-col max-[821px]:max-w-xl"
      >
        <div className="px-4">
          <WritingHeader
            section={section}
            compact={compactHeight}
            title={markdown !== null ? "Markdown" : undefined}
          >
            {mobile && !compactHeight && markdown === null && (
              <IconButton
                size="icon-lg"
                label="实时预览"
                aria-pressed={excerpt}
                title={excerpt ? "收起实时预览" : "展开实时预览"}
                onClick={() => setExcerpt(!excerpt)}
              >
                {excerpt ? <Eye /> : <EyeOff />}
              </IconButton>
            )}
            {tools}
          </WritingHeader>
        </div>
        {mobile && !compactHeight && excerpt && editor.preview && markdown === null && (
          <AnimatedContent {...motion.panel} className="shrink-0">
            <MobileSectionPreview
              content={editor.content}
              templateId={doc.template_id}
              selection={editor.preview}
              onPreview={() => editor.switchTab("preview")}
            />
          </AnimatedContent>
        )}
        <div
          id="editor-fields"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-6"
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
          initialPage={pagePosition[0] ?? 1}
          doc={doc}
          fit={screen !== "trial"}
          onCancel={() => navigate(returnScreen)}
          onApply={(template_id, style_overrides) =>
            withDraftWrite(() => {
              if (
                !history.change(
                  (prev) => ({
                    ...prev,
                    template_id,
                    content: { ...prev.content, style_overrides },
                  }),
                  false
                )
              )
                return;
              if (screen === "trial") {
                if (mobile) editor.switchTab("preview");
                toast.success(`已应用「${getTemplatePreset(template_id).name}」。`);
              }
              navigate(returnScreen);
            })
          }
        />
      ) : screen === "proof" ? (
        <PrintReview
          position={pagePosition}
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
          setRail={layout === "wide" ? (open) => setCollapsed(!open) : setDrawer}
          focusMode={focusMode}
          tab={tab}
          onTabChange={editor.switchTab}
          toolbar={
            <EditorToolbar
              mobile={mobile}
              state={state}
              editor={editor}
              onBack={back}
              onRefresh={onRefresh}
              showSectionTrigger={layout === "compact"}
              onTrial={() => openTrial()}
              onExport={(next) =>
                guard(() => {
                  if (next) setFormat(next);
                  navigate("proof");
                })
              }
              undo={undo}
              onMarkdown={toggleMarkdown}
              onImport={openImport}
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
          sections={
            <SectionList
              {...editor.list}
              template={template.name}
              onSelect={select}
              layout={layout}
              onTrial={() => openTrial()}
              onAdd={() => {
                setPanel(false);
                setDrawer(false);
                editor.list.onAdd();
              }}
            />
          }
          edit={
            mobile ? (
              edit
            ) : (
              <>
                <div
                  hidden={showStyle}
                  className={showStyle ? "hidden" : "flex min-h-0 flex-1 flex-col"}
                >
                  {edit}
                </div>
                {showStyle && (
                  <section
                    id="style-panel"
                    aria-label="整稿排版"
                    className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col gap-6 overflow-y-auto p-5 xl:p-7"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Button id="return-to-edit" size="sm" variant="ghost" onClick={toggleStyle}>
                        <ArrowLeft data-icon="inline-start" />
                        继续填写
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={resetStyle}
                        disabled={!hasStyleOverrides(settings)}
                      >
                        <RotateCcw data-icon="inline-start" />
                        恢复默认排版
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <SectionHeading>整稿排版</SectionHeading>
                      <Button variant="outline" size="sm" onClick={() => openTrial()}>
                        <LayoutTemplate data-icon="inline-start" />
                        {template.name} · 试换模板
                      </Button>
                    </div>
                    <TypographyControls
                      style={resolveEffectiveStyle(doc.template_id, settings)}
                      overrides={settings}
                      onScheme={setStyle}
                      onUpdate={updateStyle}
                    />
                  </section>
                )}
              </>
            )
          }
          preview={
            <PaperCanvas
              onTemplate={() => openTrial()}
              quickStyle={
                <TypographyControls
                  compact
                  style={resolveEffectiveStyle(doc.template_id, settings)}
                  overrides={settings}
                  onScheme={setStyle}
                  onUpdate={updateStyle}
                />
              }
              position={pagePosition}
              content={editor.content}
              example={example}
              showExample={showExample}
              onToggleExample={() => setShowExample(!showExample)}
              templateId={doc.template_id}
              selection={editor.preview}
              locate={select}
              onCorrect={editor.selectOnPaper}
              commands={editor}
              correction={
                !pending &&
                markdown === null && (
                  <>
                    <div className="mb-2 flex min-h-7 items-center gap-2 pr-9 max-[821px]:min-h-11 max-[821px]:pr-12">
                      <Text as="span" size="sm" medium className="min-w-0 flex-1 truncate">
                        {section?.title ?? "基本信息"}
                      </Text>
                      {section && item && section.items.length > 1 && (
                        <Text as="span" muted size="xs" className="tabular-nums">
                          {section.items.findIndex((entry) => entry.id === item.id) + 1} /{" "}
                          {section.items.length}
                        </Text>
                      )}
                    </div>
                    <PaperCorrection
                      key={JSON.stringify(selection)}
                      editor={editor}
                      profile={state.profile}
                    />
                  </>
                )
              }
              compact={mobile}
              focusMode={focusMode}
              toggleFocus={toggleFocus}
              adding={!!pending}
              showStyle={showStyle}
              toggleStyle={toggleStyle}
              onFit={() => openTrial(true)}
              full={full}
              toggleFull={() => setFull(!full)}
              footer={mobile ? additionActions : undefined}
            />
          }
          style={
            <MobileTypography
              position={pagePosition}
              doc={doc}
              example={showExample ? example : undefined}
              onPreview={preview}
              onTrial={openTrial}
              onScheme={setStyle}
              onUpdate={updateStyle}
              onReset={resetStyle}
            />
          }
        />
      )}
      {screen === "edit" && (
        <EditorAssistant
          key={JSON.stringify([state.authSession?.user.id, state.doc.id])}
          mobile={mobile}
          editor={editor}
          state={state}
          view={
            focusMode || (mobile && tab === "preview")
              ? "预览中"
              : showStyle || (mobile && tab === "style")
                ? "排版中"
                : "正在填写"
          }
          locate={(target) => {
            setFocusMode(false);
            select(target);
          }}
          show={(action) => {
            switch (action) {
              case "edit":
                setFocusMode(false);
                setPanel(false);
                editor.setMarkdown(null);
                editor.switchTab("edit");
                break;
              case "preview":
                if (!focusMode) preview();
                break;
              case "style":
                setFocusMode(false);
                if (mobile) editor.switchTab("style");
                else if (!showStyle) toggleStyle();
                break;
              case "proof":
                guard(() => navigate("proof"));
                break;
              case "trial":
              case "fit":
                openTrial(action === "fit");
                break;
              case "add":
                setFocusMode(false);
                setPanel(false);
                editor.list.onAdd();
                break;
            }
          }}
        />
      )}
      {state.dialogs}
      {importBase && (
        <EditorImportDialog
          base={importBase}
          onClose={() => setImportBase(null)}
          onApply={applyImport}
          restoreFocus={(event) => {
            event.preventDefault();
            const trigger = importTrigger.current;
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
            else document.getElementById("main-content")?.focus({ preventScroll: true });
          }}
        />
      )}
      {editor.dialogs && <StructureDialogs key={editor.dialogs.prompt.kind} {...editor.dialogs} />}
    </div>
  );
}
