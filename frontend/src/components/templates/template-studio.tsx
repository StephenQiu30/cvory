"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Expand } from "lucide-react";
import { PaperPreview } from "@/components/preview/paper-preview";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Select,
  SelectGroup,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import {
  getLocalDraftsSnapshot,
  getLocalDraftsServerSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
import {
  RESUME_TEMPLATE_PRESETS as templates,
  getTemplatePreset,
  type ResumeTemplatePreset,
} from "@/lib/templates/presets";
import { samples, type Example } from "@/lib/templates/samples";
import { cn } from "@/lib/utils";
import { TemplateSample } from "./template-sample";
import { UseTemplateButton } from "./use-template-button";
import { ResumeImportDialog } from "./resume-import-dialog";

function SampleTile({
  preset,
  example,
  index,
  selected,
}: {
  preset: ResumeTemplatePreset;
  example: Example;
  index: number;
  selected: boolean;
}) {
  const [pages, setPages] = useState(1);
  return (
    <li
      id={preset.id}
      className={cn(
        "min-w-0 scroll-mt-24 flex-col gap-4 min-[821px]:flex [@media(min-width:821px)_and_(max-height:660px)]:flex-col-reverse",
        selected ? "flex" : "hidden"
      )}
    >
      <div
        className="ring-foreground/5 relative aspect-[210/297] overflow-hidden rounded-sm bg-white shadow-sm ring-1 transition-shadow hover:shadow-md"
        data-nosnippet
      >
        <div aria-hidden inert>
          <PaperPreview
            templateId={preset.id}
            content={samples[example]}
            linkProfiles={false}
            onPageMetricsChange={(m) => setPages(m.pageCount)}
            placeholder={
              <TemplateSample preset={preset} example={example} priority={index === 0} />
            }
          />
        </div>
        {pages > 1 && (
          <Badge className="absolute bottom-3 left-3" variant="secondary">
            {pages} 页
          </Badge>
        )}
        <Link
          href={`/templates/${preset.id}${example === "graduate" ? "?example=graduate" : ""}`}
          aria-label={`放大${preset.name}纸样`}
          className="group focus-visible:ring-ring absolute inset-0 rounded-sm focus-visible:ring-2 focus-visible:ring-inset"
        >
          <span className="bg-background absolute right-3 bottom-3 flex size-8 items-center justify-center rounded-lg shadow-sm transition-opacity min-[821px]:opacity-0 min-[821px]:group-hover:opacity-100 min-[821px]:group-focus-visible:opacity-100">
            <Expand className="size-4" aria-hidden />
          </span>
        </Link>
      </div>
      <div className="hidden min-w-0 items-center justify-between gap-2 min-[821px]:flex">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{preset.name}</h2>
          <p className="text-muted-foreground mt-1 truncate text-sm" title={preset.tagline}>
            {preset.tagline}
          </p>
        </div>
        <UseTemplateButton templateId={preset.id} prominent />
      </div>
    </li>
  );
}
export function TemplateStudio({ initialExample }: { initialExample: Example }) {
  const [example, setExample] = useState(initialExample);
  const [index, setIndex] = useState(0);
  const preset = templates[index];
  const recent = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  )[0];
  useEffect(() => {
    let frame = 0;
    function jump() {
      const target = templates.findIndex((t) => t.id === location.hash.slice(1));
      if (target < 0) return;
      setIndex(target);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const tile = document.getElementById(templates[target].id);
        tile?.querySelector("a")?.focus({ preventScroll: true });
        tile?.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
    }
    jump();
    window.addEventListener("hashchange", jump);
    window.addEventListener("pageshow", jump);
    return () => {
      window.removeEventListener("pageshow", jump);
      window.removeEventListener("hashchange", jump);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <section
      aria-labelledby="studio-title"
      className="mx-auto flex w-full max-w-[86rem] flex-col gap-4 px-4 pt-5 min-[821px]:gap-6 min-[821px]:pt-[clamp(1rem,5svh,4rem)] sm:px-8"
    >
      <div className="mx-auto flex w-full flex-wrap items-end justify-between gap-2 min-[821px]:max-w-[clamp(48rem,143svh,82rem)]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" id="studio-title">
            新建简历
          </h1>
          {recent ? (
            <Button
              asChild
              variant="link"
              size="sm"
              className="mt-1 max-w-[min(85vw,22rem)] justify-start px-0"
            >
              <Link href={`/resume/${recent.id}`}>
                <span className="truncate">继续编辑「{recent.title}」</span>
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          ) : (
            <p className="text-muted-foreground mt-2 hidden text-sm min-[821px]:block">
              选好版式就能写，免费导出无水印 PDF。
            </p>
          )}
        </div>
        <div className="ml-auto sm:hidden">
          <ResumeImportDialog disabled={false} />
        </div>
        <div className="flex w-full flex-row-reverse items-center justify-between gap-3 min-[821px]:w-auto min-[821px]:flex-row">
          <UseTemplateButton templateId={preset.id} example={example} />
          <ToggleGroup
            type="single"
            aria-label="示例经历"
            value={example}
            onValueChange={(v) => {
              if (v === "career" || v === "graduate") setExample(v);
            }}
            variant="outline"
          >
            <ToggleGroupItem value="career">职场</ToggleGroupItem>
            <ToggleGroupItem value="graduate">应届</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-2 min-[821px]:hidden">
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label="上一款"
          onClick={() => setIndex((index + templates.length - 1) % templates.length)}
        >
          <ChevronLeft />
        </Button>
        <Select
          value={preset.id}
          onValueChange={(id) => setIndex(templates.findIndex((t) => t.id === id))}
        >
          <SelectTrigger aria-label="选择模板" className="flex-1">
            <SelectValue />
            {index + 1} / {templates.length}
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {templates.map((t) => (
                <SelectItem value={t.id} key={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label="下一款"
          onClick={() => setIndex((index + 1) % templates.length)}
        >
          <ChevronRight />
        </Button>
      </div>
      <ul
        aria-label="简历模板"
        className="mx-auto grid w-full max-w-md gap-y-10 min-[821px]:max-w-[clamp(48rem,143svh,82rem)] min-[821px]:grid-cols-3 min-[821px]:gap-x-[clamp(1.25rem,2.5vw,3rem)]"
      >
        {templates.map((t, i) => (
          <SampleTile key={t.id} preset={t} index={i} example={example} selected={i === index} />
        ))}
      </ul>
      <div className="bg-background sticky bottom-0 -mx-4 flex items-center justify-between gap-2 px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] min-[821px]:hidden sm:-mx-8 sm:px-8">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{preset.name}</h2>
          <p className="text-muted-foreground truncate text-xs">
            {getTemplatePreset(preset.id).tagline}
          </p>
        </div>
        <UseTemplateButton templateId={preset.id} prominent />
      </div>
    </section>
  );
}
