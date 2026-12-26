"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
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
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import {
  RESUME_TEMPLATE_PRESETS as templates,
  type ResumeTemplatePreset,
} from "@/lib/templates/presets";
import { samples, type Example } from "@/lib/templates/samples";
import { cn } from "@/lib/utils";
import { TemplateSample } from "./template-sample";
import { UseTemplateButton } from "./use-template-button";
import { ResumeStart } from "./resume-start";

function SampleTile({
  preset,
  example,
  selected,
}: {
  preset: ResumeTemplatePreset;
  example: Example;
  selected: boolean;
}) {
  const [pages, setPages] = useState(1);
  return (
    <li
      id={preset.id}
      className={cn(
        "min-w-0 scroll-mt-24 flex-col gap-2 min-[821px]:flex",
        selected ? "flex" : "hidden"
      )}
    >
      <div
        className="ring-foreground/10 relative aspect-[210/297] overflow-hidden bg-white shadow-sm ring-1 hover:shadow-lg motion-safe:transition-shadow"
        data-nosnippet
      >
        <div aria-hidden inert>
          <PaperPreview
            templateId={preset.id}
            content={samples[example]}
            linkProfiles={false}
            onPageMetricsChange={(m) => setPages(m.pageCount)}
            placeholder={<TemplateSample preset={preset} example={example} />}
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
      <Item className="hidden min-[821px]:flex">
        <ItemContent>
          <ItemTitle>
            <h3>{preset.name}</h3>
          </ItemTitle>
          <ItemDescription>{preset.tagline}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <UseTemplateButton templateId={preset.id} />
        </ItemActions>
      </Item>
    </li>
  );
}

export function TemplateStudio() {
  const example = useSearchParams().get("example") === "graduate" ? "graduate" : "career";
  const [index, setIndex] = useState(0);
  const preset = templates[index];

  function changeExample(value: string) {
    if (value !== "career" && value !== "graduate") return;
    const url = new URL(window.location.href);
    url.searchParams.set("example", value);
    window.history.replaceState(null, "", url);
  }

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
        const destination = window.matchMedia("(min-width:821px)").matches
          ? tile
          : document.getElementById("templates");
        destination?.scrollIntoView({ block: "start" });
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
    <>
      <ResumeStart example={example} templateIndex={index} onTemplateChange={setIndex} />
      <section
        id="templates"
        tabIndex={-1}
        aria-labelledby="templates-heading"
        className="mx-auto flex w-full max-w-md scroll-mt-20 flex-col gap-4 min-[821px]:max-w-none min-[821px]:gap-10 min-[821px]:pt-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="templates-heading"
            className="text-3xl tracking-tight min-[821px]:text-[clamp(2.5rem,3.6vw,3.5rem)]"
          >
            简历模板
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              aria-label="示例经历"
              value={example}
              onValueChange={changeExample}
              variant="outline"
            >
              <ToggleGroupItem value="career">职场</ToggleGroupItem>
              <ToggleGroupItem value="graduate">应届</ToggleGroupItem>
            </ToggleGroup>
            <UseTemplateButton templateId={preset.id} example={example} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 min-[821px]:hidden">
          <Button
            variant="ghost"
            size="icon-lg"
            className="size-11"
            aria-label="上一款"
            onClick={() => setIndex((index + templates.length - 1) % templates.length)}
          >
            <ChevronLeft />
          </Button>
          <Select
            value={preset.id}
            onValueChange={(id) => setIndex(templates.findIndex((t) => t.id === id))}
          >
            <SelectTrigger aria-label="选择模板" className="min-h-11 flex-1">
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
            className="size-11"
            aria-label="下一款"
            onClick={() => setIndex((index + 1) % templates.length)}
          >
            <ChevronRight />
          </Button>
        </div>
        <div>
          <ul
            aria-label="简历模板"
            className="grid w-full gap-y-10 min-[821px]:grid-cols-3 min-[821px]:gap-x-[clamp(1.25rem,2.5vw,3rem)]"
          >
            {templates.map((t, i) => (
              <SampleTile key={t.id} preset={t} example={example} selected={i === index} />
            ))}
          </ul>
          <div className="bg-background sticky bottom-0 -mx-4 flex items-center justify-between gap-2 px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] min-[821px]:hidden">
            <div className="min-w-0">
              <h3 className="truncate font-medium">{preset.name}</h3>
              <p className="text-muted-foreground truncate text-xs">{preset.tagline}</p>
            </div>
            <UseTemplateButton templateId={preset.id} prominent />
          </div>
        </div>
      </section>
    </>
  );
}
