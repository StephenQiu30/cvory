"use client";

import { Text } from "@/components/ui/typeset";
import { motion } from "@/components/motion/presets";
import FadeContent from "@/components/react-bits/FadeContent";
import { SectionHeading } from "@/components/layout/headings";
import { PaperFrame, PaperViewport } from "@/components/preview/paper-frame";
import { DialogPanel } from "@/components/shared/dialogs";
import { useToast } from "@/components/shared/notifications";
import { TemplateSelect } from "@/components/templates/template-select";
import { IconButton } from "@/components/shared/icon-button";
import { ButtonGroup } from "@/components/ui/button-group";
import { paperSurface } from "@/components/layout/writing-surface";
import { Field, FieldLabel } from "@/components/ui/field";
import { BasicLayout } from "@/components/layout/basic-layout";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { PaperNavigation, usePaperPages } from "@/components/preview/paper-navigation";
import { PaperPreview } from "@/components/preview/paper-preview";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogTitle,
  DialogHeader,
  DialogClose,
  DialogFooter,
} from "@/components/ui/dialog";
import { PendingButton } from "@/components/shared/pending-button";
import {
  type LocalResumeDocument,
  type StyleOverrides,
  type SupportedTemplateId,
} from "@/lib/contract/contract";
import { sameRevision } from "@/lib/storage/authoring";
import { buildSmartCompressionLadder, type PaperPageMetrics } from "@/lib/templates/smart-one-page";
import {
  RESUME_TEMPLATE_PRESETS,
  matchingScheme,
  getTemplatePreset,
  hasStyleOverrides,
  resolveEffectiveStyle,
} from "@/lib/templates/presets";
import { cn } from "@/lib/utils";
import { ReviewHeader } from "./print-review";
import { emptyPaperExample } from "@/lib/templates/samples";
import { TypographyControls } from "./typography-controls";

interface Props {
  initialPage: number;
  doc: LocalResumeDocument;
  onCancel: () => void;
  onApply: (templateId: SupportedTemplateId, style: StyleOverrides) => void;
  fit: boolean;
}
export function TemplateTrial({ doc, onCancel, onApply, fit, initialPage }: Props) {
  const [source, setSource] = useState(doc);
  const [templateId, setTemplateId] = useState(source.template_id);
  const [settings, setSettings] = useState(source.content.style_overrides);
  const [view, setView] = useState<"original" | "trial">("trial");
  const [compress, setCompress] = useState<number | null>(fit ? 0 : null);
  const toast = useToast();
  const changed = !sameRevision(source, doc);
  useEffect(() => {
    if (changed) toast.backgroundError("稿件已更新", "应用前请重新试排。");
  }, [changed, toast]);
  const differs =
    templateId !== source.template_id ||
    JSON.stringify(settings) !== JSON.stringify(source.content.style_overrides);
  const oldPage = useState(initialPage);
  const trialPage = useState(initialPage);
  const {
    viewport: old,
    metrics: original,
    setMetrics: setOriginal,
    navigation: originalNav,
  } = usePaperPages(true, oldPage);
  const {
    viewport: trial,
    metrics: candidate,
    setMetrics: setCandidate,
    navigation: trialNav,
  } = usePaperPages(compress === null, trialPage);
  const example = useMemo(() => emptyPaperExample(source.content), [source.content]);
  const content = example ?? source.content;
  const ladder = useMemo(
    () => [
      settings,
      ...buildSmartCompressionLadder(resolveEffectiveStyle(templateId, settings), settings),
    ],
    [settings, templateId]
  );
  const current = compress === null ? settings : ladder[compress];
  const preview = useMemo(() => ({ ...content, style_overrides: current }), [content, current]);
  const busy = compress !== null;
  const style = resolveEffectiveStyle(templateId, current);

  // Each step measures the actual A4 renderer. Nothing touches the draft until Apply.
  const frame = useRef(0);
  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), [preview]);
  function measured(m: PaperPageMetrics) {
    setCandidate(m);
    if (compress === null) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      // PaperPreview will measure again when the requested font subsets finish loading.
      if (document.fonts.status === "loading") return;
      if (m.pageCount === 1) {
        setSettings(current);
        toast.success(
          compress === 0 ? "已在一页内。" : `试排为 1 页，正文 ${style.font_size_pt} pt。`
        );
        setCompress(null);
      } else if (compress + 1 < ladder.length) {
        setCompress(compress + 1);
      } else {
        toast.info("仍超过一页", `已试至 ${style.font_size_pt} pt，保留原排版。`);
        setCompress(null);
      }
    });
  }
  function fitPage() {
    setView("trial");
    toast.dismiss();
    setCompress(0);
  }
  function choose(id: SupportedTemplateId) {
    setCompress(null);
    setView("trial");
    setTemplateId(id);
    toast.dismiss();
  }
  function switchView(next: "original" | "trial") {
    const from = view === "original" ? old.current : trial.current;
    const to = next === "original" ? old.current : trial.current;
    if (from && to) to.scrollTo({ top: from.scrollTop, behavior: "instant" });
    setView(next);
  }
  function adjust(next: StyleOverrides) {
    setSettings(next);
    setView("trial");
    toast.dismiss();
    setCompress(null);
  }
  const preset = getTemplatePreset(templateId);
  function stepTemplate(direction: -1 | 1) {
    const templates = RESUME_TEMPLATE_PRESETS;
    const next = (templates.indexOf(preset) + direction + templates.length) % templates.length;
    choose(templates[next].id);
  }
  const scheme = matchingScheme(current);
  const controls = (
    <div className="flex flex-col gap-4">
      <TypographyControls
        style={style}
        overrides={current}
        onScheme={adjust}
        onUpdate={(key, value) => adjust({ ...settings, [key]: value })}
      />
      {scheme && scheme.recommended !== templateId && (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => choose(scheme.recommended)}
        >
          搭配「{getTemplatePreset(scheme.recommended).name}」试排
        </Button>
      )}
      <Button
        size="sm"
        variant="outline"
        disabled={!hasStyleOverrides(settings) || busy}
        onClick={() => {
          setSettings({});
          toast.dismiss();
          setView("trial");
        }}
      >
        <RotateCcw data-icon="inline-start" />
        恢复模板默认排版
      </Button>
    </div>
  );
  return (
    <BasicLayout
      mode="editor"
      toolbar={
        <ReviewHeader title={fit ? "试排一页" : "试换模板"} doc={source} onClose={onCancel}>
          <div className="min-[1001px]:hidden">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" disabled={busy}>
                  <SlidersHorizontal data-icon="inline-start" />
                  排版
                </Button>
              </DialogTrigger>
              <DialogPanel aria-describedby={undefined}>
                <DialogHeader>
                  <DialogTitle>试排设置</DialogTitle>
                </DialogHeader>
                {controls}
                <DialogFooter>
                  <DialogClose asChild>
                    <Button>继续对比</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogPanel>
            </Dialog>
          </div>
        </ReviewHeader>
      }
      contentClassName="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)_auto] min-[540px]:max-[821px]:landscape:grid-cols-[14rem_minmax(0,1fr)] min-[540px]:max-[821px]:landscape:grid-rows-[minmax(0,1fr)_auto] min-[1001px]:grid-cols-[17rem_minmax(0,1fr)] min-[1001px]:grid-rows-[minmax(0,1fr)_auto]"
    >
      <aside
        aria-label="试排设置"
        className="flex min-h-0 flex-col gap-2 overflow-y-auto px-4 pb-2 min-[1001px]:gap-5 min-[1001px]:p-5"
      >
        <Field>
          <FieldLabel htmlFor="trial-template" className="sr-only">
            选择试排模板
          </FieldLabel>
          <ButtonGroup aria-label="试排模板" className="w-full">
            <IconButton
              label="上一款模板"
              variant="outline"
              disabled={busy}
              onClick={() => stepTemplate(-1)}
            >
              <ChevronLeft />
            </IconButton>
            <TemplateSelect
              id="trial-template"
              disabled={busy}
              value={templateId}
              onValueChange={choose}
              className="min-w-0 flex-1"
            />
            <IconButton
              label="下一款模板"
              variant="outline"
              disabled={busy}
              onClick={() => stepTemplate(1)}
            >
              <ChevronRight />
            </IconButton>
          </ButtonGroup>
        </Field>
        <div className="max-[1001px]:hidden">{controls}</div>
        <div className="flex shrink-0 items-center justify-between gap-2 min-[821px]:hidden min-[540px]:landscape:flex-col">
          <ToggleGroup
            type="single"
            value={view}
            variant="outline"
            aria-label="对比视图"
            onValueChange={(v) => {
              if (v === "original" || v === "trial") switchView(v);
            }}
          >
            <ToggleGroupItem value="original" className="mobile-control">
              原稿
              <Text as="span" className="max-[380px]:sr-only">
                {original?.pageCount ?? "…"} 页
              </Text>
            </ToggleGroupItem>
            <ToggleGroupItem value="trial" className="mobile-control">
              试排
              <Text as="span" className="max-[380px]:sr-only">
                {candidate?.pageCount ?? "…"} 页
              </Text>
            </ToggleGroupItem>
          </ToggleGroup>
          {view === "original" ? (
            <PaperNavigation {...originalNav} />
          ) : (
            !busy && <PaperNavigation {...trialNav} />
          )}
        </div>
      </aside>
      <section className="flex min-h-0 min-w-0 flex-col" aria-label="同稿对比">
        {example && (
          <Text muted size="sm" className="pt-2 text-center">
            版式示例 · 仅应用排版
          </Text>
        )}
        <div className="relative grid min-h-0 flex-1 grid-cols-1 gap-3 px-3 min-[821px]:grid-cols-2 min-[821px]:px-5">
          {(["original", "trial"] as const).map((key) => {
            const was = key === "original";
            const id = was ? source.template_id : templateId;
            const caption = was ? "原稿" : "试排";
            const label = getTemplatePreset(id).name;
            const paper = (
              <PaperFrame className="mx-auto max-w-[210mm] min-[821px]:max-w-[clamp(22rem,70.7cqh,210mm)]">
                <PaperPreview
                  templateId={id}
                  key={!was && busy ? "fit" : "actual"}
                  content={was ? content : preview}
                  linkProfiles={false}
                  onPageMetricsChange={was ? setOriginal : measured}
                />
              </PaperFrame>
            );
            return (
              <div
                key={key}
                className={cn(
                  "col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col",
                  !was && "min-[821px]:col-start-2",
                  key !== view && "max-[821px]:invisible"
                )}
              >
                <div className="hidden min-h-12 shrink-0 items-center justify-between gap-2 px-2 min-[821px]:flex">
                  <SectionHeading size="compact">
                    {caption} · {label}
                  </SectionHeading>
                  {(was || !busy) && <PaperNavigation {...(was ? originalNav : trialNav)} />}
                </div>
                <PaperViewport
                  className={cn(paperSurface, "min-[821px]:[container-type:size]")}
                  aria-label={caption + "纸面"}
                  ref={was ? old : trial}
                >
                  {was ? (
                    paper
                  ) : (
                    <FadeContent {...motion.feedback} replayKey={id}>
                      {paper}
                    </FadeContent>
                  )}
                </PaperViewport>
              </div>
            );
          })}
        </div>
      </section>
      <div className="col-span-full flex flex-wrap items-center gap-2 px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        {changed ? (
          <Button
            size="sm"
            onClick={() => {
              setSource(doc);
              setTemplateId(doc.template_id);
              setSettings(doc.content.style_overrides);
              setCompress(null);
              toast.dismiss();
            }}
          >
            重新试排
          </Button>
        ) : (
          <>
            {busy && (
              <Text as="span" role="status" size="sm">
                正在试排…
              </Text>
            )}
            {!busy && candidate && candidate.pageCount > 1 && (
              <Button variant="outline" className="mobile-control" onClick={fitPage}>
                <Minimize2 data-icon="inline-start" />
                试试排成一页
              </Button>
            )}
          </>
        )}
        <div className="ml-auto flex w-full gap-2 min-[500px]:w-auto">
          <Button
            variant="outline"
            className="mobile-control max-[500px]:flex-1"
            onClick={onCancel}
          >
            取消
          </Button>
          <PendingButton
            className="mobile-control max-[500px]:flex-1"
            busy={busy}
            disabled={changed || !candidate || !differs}
            icon={<Check data-icon="inline-start" />}
            onClick={() => onApply(templateId, settings)}
          >
            应用版式
          </PendingButton>
        </div>
      </div>
    </BasicLayout>
  );
}
