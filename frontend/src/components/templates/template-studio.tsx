"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { ArrowUpRight, Check, Clock3, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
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
          <h2 className="text-sm font-medium" id="template-heading">
            选择模板
          </h2>
          <ToggleGroup
            orientation="vertical"
            type="single"
            spacing={2}
            value={active.id}
            onValueChange={(value) => {
              if (value) {
                window.history.replaceState(null, "", "#" + value);
                window.dispatchEvent(new HashChangeEvent("hashchange"));
              }
            }}
            className="w-full"
            aria-labelledby="template-heading"
          >
            {RESUME_TEMPLATE_PRESETS.map((preset) => (
              <ToggleGroupItem
                id={preset.id}
                key={preset.id}
                value={preset.id}
                aria-label={preset.name}
                className="h-auto min-h-16 justify-start gap-4 py-2"
              >
                <span
                  aria-hidden
                  className="block aspect-[210/297] w-9 shrink-0 overflow-hidden shadow-sm md:w-11"
                >
                  <TemplateSample preset={preset} />
                </span>
                <span className="grid min-w-0 gap-1 text-left">
                  <span>{preset.name}</span>
                  <span className="text-muted-foreground truncate text-xs font-normal sm:text-sm">
                    {preset.scenario}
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
      <div className="bg-muted/60 grid min-w-0 gap-4 rounded-2xl p-4 sm:px-7 sm:pb-7">
        <div className="flex items-center justify-between gap-2">
          <div aria-live="polite" className="flex items-center gap-2 text-sm font-medium">
            {active.name}
            <Badge variant="outline">A4</Badge>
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
          className="focus-visible:ring-ring mx-auto block aspect-[210/297] w-full max-w-[min(31rem,53svh)] overflow-hidden shadow-md focus-visible:ring-2"
        >
          <TemplateSample preset={active} priority />
        </Link>
      </div>
    </section>
  );
}
