"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { SectionHeading } from "@/components/layout/headings";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TemplateChoice } from "./template-choice";
import {
  FEATURED_TEMPLATE_COUNT as featuredCount,
  RESUME_TEMPLATE_PRESETS as templates,
} from "@/lib/templates/presets";
import { writingSamples } from "@/lib/templates/samples";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { templateGrid, TemplateTile } from "./template-cover";
import { ResumeStart } from "./resume-start";

export function TemplateStudio() {
  const router = useRouter();
  const params = useSearchParams();
  const example = params.get("example") === "graduate" ? "graduate" : "career";
  const choice = use(TemplateChoice);
  if (!choice) throw new Error("TemplateStudio requires HomeTemplateChoice");
  const { templateId, setTemplateId, setWriting, tryTemplate } = choice;
  const sample = writingSamples[example];
  const expanded = params.get("templates") === "all";
  const library = new URLSearchParams();
  if (example === "graduate") library.set("example", example);
  if (!expanded) library.set("templates", "all");
  const href = (library.size ? `/?${library}` : "/") + "#templates";

  function changeExample(value: string) {
    if (value !== "career" && value !== "graduate") return;
    const url = new URL(window.location.href);
    url.searchParams.set("example", value);
    window.history.replaceState(null, "", url);
  }

  useEffect(() => {
    let frame = 0;
    function jump() {
      const index = templates.findIndex((t) => t.id === location.hash.slice(1));
      if (index < 0) return;
      const id = templates[index].id;
      setTemplateId(id);
      if (index >= featuredCount && !expanded) {
        const url = new URL(location.href);
        url.searchParams.set("templates", "all");
        router.replace(url.pathname + url.search + url.hash, { scroll: false });
        return;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const link = document.getElementById(id)?.querySelector("a");
        link?.focus({ preventScroll: true });
        link?.scrollIntoView({ block: "center" });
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
  }, [expanded, router, setTemplateId]);

  return (
    <>
      <ResumeStart
        starter={example}
        templateId={templateId}
        onTemplateChange={setTemplateId}
        onWritingChange={setWriting}
      />
      <section
        id="templates"
        aria-labelledby="templates-heading"
        className="flex scroll-mt-20 flex-col gap-4 sm:gap-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeading size="display" id="templates-heading" tabIndex={-1}>
            简历模板
          </SectionHeading>
          <ToggleGroup
            type="single"
            aria-label="示例经历"
            value={example}
            onValueChange={changeExample}
            className="sm:mr-auto sm:ml-3 max-[821px]:[&_button]:min-h-11"
          >
            <ToggleGroupItem value="career">职场</ToggleGroupItem>
            <ToggleGroupItem value="graduate">应届</ToggleGroupItem>
          </ToggleGroup>
          <Button asChild variant="ghost" size="sm" className="max-[821px]:min-h-11">
            <Link
              href={href}
              replace
              aria-expanded={expanded}
              aria-controls="template-list"
              onNavigate={(event) => {
                event.preventDefault();
                window.history.replaceState(null, "", href);
                document.getElementById("templates")?.scrollIntoView({ block: "start" });
              }}
            >
              {expanded ? (
                <>
                  收起
                  <ChevronUp data-icon="inline-end" />
                </>
              ) : (
                <>
                  全部 {templates.length} 款<ChevronDown data-icon="inline-end" />
                </>
              )}
            </Link>
          </Button>
        </div>
        <ul id="template-list" aria-label="简历模板" className={templateGrid(templates.length)}>
          {templates.map((preset, index) => (
            <TemplateTile
              key={preset.id}
              hidden={!expanded && index >= featuredCount}
              onTry={tryTemplate}
              preset={preset}
              example={example}
              href={`/templates/${preset.id}${example === "graduate" ? "?example=graduate" : ""}`}
            />
          ))}
        </ul>
        <Collapsible className="flex flex-col items-start gap-3">
          <SectionHeading size="compact" id="examples-heading">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="group max-[821px]:min-h-11">
                {sample.heading}
                <ChevronDown aria-hidden className="group-data-[state=open]:rotate-180" />
              </Button>
            </CollapsibleTrigger>
          </SectionHeading>
          <CollapsibleContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-3 text-sm leading-relaxed">
              <dt className="text-muted-foreground">原句</dt>
              <dd className="text-muted-foreground">{sample.before}</dd>
              <dt>示例</dt>
              <dd>{sample.after}</dd>
            </dl>
          </CollapsibleContent>
        </Collapsible>
      </section>
    </>
  );
}
