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
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
                className="bg-muted/50 focus-visible:ring-ring block rounded-lg border p-3 focus-visible:ring-2"
                aria-label={"查看" + p.name + "完整纸样"}
              >
                <div className="mx-auto max-w-[min(100%,44svh)] shadow-sm">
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
      className="grid min-w-0 items-center gap-6 md:grid-cols-[minmax(0,0.94fr)_minmax(0,1.15fr)] md:gap-10 lg:gap-20"
    >
      <div className="flex min-w-0 flex-col gap-5 md:gap-7">
        <div>
          <h1 id="home-title" className="text-3xl font-semibold tracking-tight lg:text-5xl">
            制作求职简历
          </h1>
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed sm:text-base">
            免登录，免费导出 PDF、Word 和 PNG。
          </p>
        </div>
        <RecentDraft />
        <div className="grid gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium" id="template-heading">
              选择模板 · {RESUME_TEMPLATE_PRESETS.length} 款
            </h2>
            <CompareTemplates current={active.id} />
          </div>
          <ToggleGroup
            orientation="horizontal"
            type="single"
            variant="outline"
            spacing={2}
            value={active.id}
            onValueChange={(value) => {
              if (value) {
                window.history.replaceState(null, "", "#" + value);
                window.dispatchEvent(new HashChangeEvent("hashchange"));
              }
            }}
            className="grid w-full grid-cols-2 gap-2"
            aria-labelledby="template-heading"
          >
            {RESUME_TEMPLATE_PRESETS.map((preset) => (
              <ToggleGroupItem
                id={preset.id}
                key={preset.id}
                value={preset.id}
                aria-label={preset.name}
                className="h-auto w-full min-w-0 justify-start gap-2.5 p-2"
              >
                <span
                  aria-hidden
                  className="block aspect-[210/297] w-7 shrink-0 overflow-hidden border shadow-xs lg:w-8"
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
        <div className="flex flex-wrap gap-2">
          <UseTemplateButton templateId={active.id} prominent label="新建空白简历" />
          <ResumeImportDialog disabled={false} prominent template={active.id} />
        </div>
      </div>
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle aria-live="polite" className="flex items-center gap-2">
            <span>{active.name}</span>
            <Badge variant="outline">A4</Badge>
          </CardTitle>
          <CardAction>
            <Button asChild size="sm" variant="ghost">
              <Link href={detail}>
                <SlidersHorizontal data-icon="inline-start" />
                预览与排版
              </Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <div className="bg-muted/50 rounded-lg p-4 sm:p-6">
            <Link
              href={detail}
              aria-label={`查看纸样：${active.name}`}
              className="focus-visible:ring-ring mx-auto block aspect-[210/297] w-full max-w-[min(31rem,53svh)] overflow-hidden shadow-sm focus-visible:ring-2"
            >
              <TemplateSample preset={active} priority />
            </Link>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
