"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { ArrowUpRight, Check, Clock3, Columns3, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Item,
  ItemContent,
  ItemTitle,
  ItemMedia,
  ItemActions,
  ItemDescription,
} from "@/components/ui/item";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
import { RESUME_TEMPLATE_PRESETS, getTemplatePreset } from "@/lib/templates/presets";
import { TemplateSample } from "./template-sample";
import { UseTemplateButton } from "./use-template-button";
import { ResumeImportDialog } from "./resume-import-dialog";

function CompareTemplates({ current }: { current: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Columns3 data-icon="inline-start" />
          对比模板
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[94dvh] flex-col sm:max-w-[min(94vw,82rem)]">
        <DialogHeader>
          <DialogTitle>对比模板</DialogTitle>
          <DialogDescription>
            同一份示例简历，按各模板的默认排版展示。点击纸样可放大并调整样式。
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 gap-6 overflow-y-auto overscroll-contain p-1 md:grid-cols-3">
          {RESUME_TEMPLATE_PRESETS.map((p) => (
            <section key={p.id} className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h3 className="font-semibold">{p.name}</h3>
                {p.id === current && <Badge variant="secondary">当前选择</Badge>}
              </div>
              <p className="text-muted-foreground text-sm">{p.tagline}</p>
              <Link
                href={"/templates/" + p.id}
                className="bg-muted/50 focus-visible:ring-ring block rounded-lg p-3 focus-visible:ring-2"
                aria-label={"查看" + p.name + "完整纸样"}
              >
                <div className="ring-border mx-auto max-w-[min(100%,44svh)] shadow-sm ring-1">
                  <TemplateSample preset={p} />
                </div>
              </Link>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground text-xs tabular-nums">
                  {p.defaults.font_size_pt} pt · {p.defaults.line_height} 倍行距
                </span>
                <UseTemplateButton templateId={p.id} />
              </div>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RecentDraft() {
  const [latest] = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  if (!latest) return null;
  return (
    <Item variant="muted" size="sm">
      <ItemMedia variant="icon">
        <Clock3 />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemDescription>最近编辑</ItemDescription>
        <ItemTitle className="max-w-full">
          <span className="truncate">{latest.title || "未命名简历"}</span>
        </ItemTitle>
      </ItemContent>
      <ItemActions>
        <Button asChild size="sm" variant="outline">
          <Link href={`/resume/${latest.remote_id ?? latest.id}`}>
            继续编辑
            <ArrowUpRight data-icon="inline-end" />
          </Link>
        </Button>
      </ItemActions>
    </Item>
  );
}

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHash = () => window.location.hash.slice(1);
const initialHash = () => "";

export function TemplateStudio() {
  const hash = useSyncExternalStore(subscribeHash, readHash, initialHash);
  useEffect(() => {
    const selected = RESUME_TEMPLATE_PRESETS.find((p) => p.id === window.location.hash.slice(1));
    if (selected) document.getElementById(selected.id)?.focus({ preventScroll: true });
  }, []);

  const active =
    RESUME_TEMPLATE_PRESETS.find((p) => p.id === hash) ?? getTemplatePreset("classic-single");
  const detail = "/templates/" + active.id;

  return (
    <section
      id="templates"
      aria-labelledby="home-title"
      className="bg-muted/30 w-full border-b bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:24px_24px]"
    >
      <div className="mx-auto grid w-full max-w-6xl min-w-0 items-center gap-10 px-4 py-10 sm:px-6 md:py-14 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-16 lg:py-16">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-3">
            <Badge variant="secondary" className="w-fit">
              开源免费 · 免登录即写即导
            </Badge>
            <h1
              id="home-title"
              className="text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl lg:leading-[1.12]"
            >
              制作极简求职简历
            </h1>
            <p className="text-muted-foreground max-w-md text-sm leading-relaxed sm:text-base">
              打开即写，实时呈现在 A4 纸面。免费导出无水印 PDF、可编辑 Word 与 PNG。
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <UseTemplateButton templateId={active.id} prominent label="新建空白简历" />
            <ResumeImportDialog disabled={false} prominent template={active.id} />
          </div>

          <RecentDraft />

          <div className="grid gap-3 border-t pt-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium" id="template-heading">
                选择模板 · {RESUME_TEMPLATE_PRESETS.length} 款
              </h2>
              <CompareTemplates current={active.id} />
            </div>
            <ToggleGroup
              orientation="horizontal"
              type="single"
              spacing={1}
              value={active.id}
              onValueChange={(value) => {
                if (value) {
                  window.history.replaceState(null, "", "#" + value);
                  window.dispatchEvent(new HashChangeEvent("hashchange"));
                }
              }}
              className="grid w-full grid-cols-2 gap-1.5"
              aria-labelledby="template-heading"
            >
              {RESUME_TEMPLATE_PRESETS.map((preset) => (
                <ToggleGroupItem
                  id={preset.id}
                  key={preset.id}
                  value={preset.id}
                  aria-label={preset.name}
                  className="hover:bg-background/70 data-[state=on]:bg-background data-[state=on]:ring-border h-auto w-full min-w-0 justify-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors data-[state=on]:shadow-xs data-[state=on]:ring-1"
                >
                  <span
                    aria-hidden
                    className="ring-border block aspect-[210/297] w-7 shrink-0 overflow-hidden shadow-xs ring-1 lg:w-8"
                  >
                    <TemplateSample preset={preset} />
                  </span>
                  <span className="grid min-w-0 gap-0.5 text-left">
                    <span className="truncate">{preset.name}</span>
                    <span className="text-muted-foreground hidden truncate text-xs font-normal xl:block">
                      {preset.badge}
                    </span>
                  </span>
                  {preset.id === active.id && (
                    <Check data-icon="inline-end" className="ml-auto" aria-hidden />
                  )}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span aria-live="polite" className="truncate text-sm font-medium">
                {active.name}
              </span>
              <Badge variant="outline">A4</Badge>
              <span className="text-muted-foreground hidden truncate text-xs sm:inline">
                {active.tagline}
              </span>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link href={detail}>
                <SlidersHorizontal data-icon="inline-start" />
                预览与排版
              </Link>
            </Button>
          </div>

          <Link
            href={detail}
            aria-label={`查看纸样：${active.name}`}
            className="focus-visible:ring-ring ring-border mx-auto block aspect-[210/297] w-full max-w-[min(32rem,58svh)] overflow-hidden shadow-xl ring-1 transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2"
          >
            <TemplateSample preset={active} priority />
          </Link>

          <p className="text-muted-foreground text-center text-xs tabular-nums">
            {active.defaults.font_size_pt} pt · {active.defaults.line_height} 倍行距 ·
            点击纸面调整样式
          </p>
        </div>
      </div>
    </section>
  );
}
