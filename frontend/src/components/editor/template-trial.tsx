"use client";

import { SectionHeading } from "@/components/layout/headings";
import { PaperFrame } from "@/components/preview/paper-frame";
import { DialogPanel } from "@/components/shared/dialogs";
import { StatusAlert } from "@/components/shared/feedback";
import { TemplateSelect } from "@/components/templates/template-select";
import { ColorSwatch } from "./color-swatch";
import { BasicLayout } from "@/components/layout/basic-layout";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Check, Minimize2, RotateCcw, SlidersHorizontal } from "lucide-react";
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
  getTemplatePreset,
  hasStyleOverrides,
  resolveEffectiveStyle,
} from "@/lib/templates/presets";
import { cn } from "@/lib/utils";
import { ReviewHeader } from "./print-review";
import { emptyPaperExample } from "@/lib/templates/samples";
import { TypographyControls } from "./typography-controls";

interface Props {
  doc: LocalResumeDocument;
  onCancel: () => void;
  onApply: (templateId: SupportedTemplateId, style: StyleOverrides) => void;
  fit: boolean;
}
export function TemplateTrial({ doc, onCancel, onApply, fit }: Props) {
  const [source, setSource] = useState(doc);
  const [templateId, setTemplateId] = useState(source.template_id);
  const [settings, setSettings] = useState(source.content.style_overrides);
  const [view, setView] = useState<"original" | "trial">("trial");
  const [original, setOriginal] = useState<PaperPageMetrics>();
  const [candidate, setCandidate] = useState<PaperPageMetrics>();
  const [compress, setCompress] = useState<number | null>(fit ? 0 : null);
  const [feedback, setFeedback] = useState("");
  const changed = !sameRevision(source, doc);
  const differs =
    templateId !== source.template_id ||
    JSON.stringify(settings) !== JSON.stringify(source.content.style_overrides);
  const trial = useRef<HTMLDivElement>(null);
  const old = useRef<HTMLDivElement>(null);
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
        setFeedback(
          compress === 0 ? "已在一页内。" : `试排为 1 页，正文 ${style.font_size_pt} pt。`
        );
        setCompress(null);
      } else if (compress + 1 < ladder.length) {
        setCompress(compress + 1);
      } else {
        setFeedback(`试至 ${style.font_size_pt} pt 仍超过一页，已保留原排版。`);
        setCompress(null);
      }
    });
  }
  function fitPage() {
    setView("trial");
    setFeedback("");
    setCompress(0);
  }
  function choose(id: SupportedTemplateId) {
    setCompress(null);
    setView("trial");
    setTemplateId(id);
    setFeedback("");
  }
  function switchView(next: "original" | "trial") {
    const from = view === "original" ? old.current : trial.current;
    const to = next === "original" ? old.current : trial.current;
    if (from && to) to.scrollTop = from.scrollTop;
    setView(next);
  }
  function nextPage() {
    setView("trial");
    requestAnimationFrame(() => {
      const parent = trial.current;
      if (!parent) return;
      const marker = parent.querySelector<HTMLElement>('[data-page-number="2"]');
      const offset = marker?.getBoundingClientRect();
      parent.scrollTop =
        offset && offset.height
          ? parent.scrollTop + offset.top - parent.getBoundingClientRect().top
          : (parent.clientWidth * 297) / 210;
    });
  }
  const controls = (
    <div className="flex flex-col gap-4">
      <TypographyControls
        style={style}
        overrides={current}
        onUpdate={(key, value) => {
          setSettings({ ...settings, [key]: value });
          setView("trial");
          setFeedback("");
          setCompress(null);
        }}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={!hasStyleOverrides(settings) || busy}
        onClick={() => {
          setSettings({});
          setFeedback("");
          setView("trial");
        }}
      >
        <RotateCcw data-icon="inline-start" />
        恢复模板默认排版
      </Button>
    </div>
  );
  const status = busy ? "正在试排…" : feedback;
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
      contentClassName="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)_auto] min-[1001px]:grid-cols-[17rem_minmax(0,1fr)] min-[1001px]:grid-rows-[minmax(0,1fr)_auto]"
    >
      <aside
        aria-label="试排设置"
        className="flex min-h-0 flex-col gap-5 overflow-y-auto px-4 pb-3 min-[1001px]:p-5"
      >
        <div className="min-[1001px]:hidden">
          <TemplateSelect
            label="选择试排模板"
            disabled={busy}
            value={templateId}
            onValueChange={choose}
          />
        </div>
        <div className="hidden flex-col gap-4 min-[1001px]:flex">
          <SectionHeading size="compact">选择模板</SectionHeading>
          <ToggleGroup
            type="single"
            disabled={busy}
            orientation="vertical"
            spacing={1}
            value={templateId}
            aria-label="选择试排模板"
            className="w-full"
            onValueChange={(v) => {
              if (v) choose(v as SupportedTemplateId);
            }}
          >
            {RESUME_TEMPLATE_PRESETS.map((p) => (
              <ToggleGroupItem key={p.id} value={p.id} className="w-full justify-start">
                <ColorSwatch color={p.defaults.accent_color} />
                {p.name}
                {p.id === templateId && <Check className="ml-auto" aria-hidden />}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {controls}
        </div>
      </aside>
      <section className="flex min-h-0 min-w-0 flex-col" aria-label="同稿对比">
        {example && (
          <p className="pt-2 text-center text-sm">空白简历使用示例对比版式。应用后只更改排版。</p>
        )}
        <div className="flex shrink-0 justify-center py-3 min-[821px]:hidden">
          <ToggleGroup
            type="single"
            value={view}
            variant="outline"
            aria-label="对比视图"
            onValueChange={(v) => {
              if (v === "original" || v === "trial") switchView(v);
            }}
          >
            <ToggleGroupItem value="original">
              原稿 · {original?.pageCount ?? "…"} 页
            </ToggleGroupItem>
            <ToggleGroupItem value="trial">试排 · {candidate?.pageCount ?? "…"} 页</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="relative grid min-h-0 flex-1 grid-cols-1 gap-3 px-3 min-[821px]:grid-cols-2 min-[821px]:px-5">
          {(["original", "trial"] as const).map((key) => {
            const was = key === "original";
            const id = was ? source.template_id : templateId;
            const metrics = was ? original : candidate;
            const caption = was ? "原稿" : "试排";
            const label = getTemplatePreset(id).name;
            return (
              <div
                key={key}
                className={cn(
                  "col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col",
                  !was && "min-[821px]:col-start-2",
                  key !== view && "max-[821px]:invisible"
                )}
              >
                <SectionHeading
                  size="compact"
                  className="hidden shrink-0 items-baseline justify-between gap-1 px-2 py-4 min-[821px]:flex"
                >
                  {caption} · {label}
                  <span className="text-foreground/75 text-xs font-normal">
                    {metrics?.estimated ? "预计" : ""}
                    {metrics?.pageCount ?? "…"} 页
                  </span>
                </SectionHeading>
                <div
                  role="region"
                  aria-label={caption + "纸面"}
                  ref={was ? old : trial}
                  tabIndex={0}
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-4"
                >
                  <PaperFrame className="mx-auto max-w-[210mm]">
                    <PaperPreview
                      templateId={id}
                      key={!was && busy ? "fit" : "actual"}
                      content={was ? content : preview}
                      linkProfiles={false}
                      onPageMetricsChange={was ? setOriginal : measured}
                    />
                  </PaperFrame>
                </div>
              </div>
            );
          })}
        </div>
        {candidate && candidate.pageCount > 1 && (
          <Button
            variant="ghost"
            onClick={nextPage}
            className="mx-3 my-1 min-h-10 min-w-0 self-center"
          >
            <span className="truncate">
              {candidate.nextSection ? `第 2 页从「${candidate.nextSection}」开始` : "查看第 2 页"}
            </span>
            <ArrowDown data-icon="inline-end" />
          </Button>
        )}
      </section>
      <div className="col-span-full flex flex-wrap items-center gap-2 px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        {changed ? (
          <StatusAlert
            actions={
              <Button
                size="sm"
                onClick={() => {
                  setSource(doc);
                  setTemplateId(doc.template_id);
                  setSettings(doc.content.style_overrides);
                  setCompress(null);
                  setFeedback("");
                }}
              >
                重新试排
              </Button>
            }
          >
            稿件已更新，应用前请重新试排。
          </StatusAlert>
        ) : (
          <>
            {status && (
              <span role="status" className="text-sm">
                {status}
              </span>
            )}
            {!busy && candidate && candidate.pageCount > 1 && (
              <Button variant="outline" onClick={fitPage}>
                <Minimize2 data-icon="inline-start" />
                试试排成一页
              </Button>
            )}
          </>
        )}
        <div className="ml-auto flex w-full gap-2 sm:w-auto">
          <Button variant="outline" className="min-h-11 flex-1 sm:min-w-24" onClick={onCancel}>
            取消
          </Button>
          <PendingButton
            className="min-h-11 flex-1 sm:min-w-32"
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
