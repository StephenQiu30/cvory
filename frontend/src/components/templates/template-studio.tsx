"use client";

import { motion } from "@/components/motion/presets";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { SectionHeading } from "@/components/layout/headings";
import AnimatedContent from "@/components/react-bits/AnimatedContent";
import FadeContent from "@/components/react-bits/FadeContent";
import ShinyText from "@/components/react-bits/ShinyText";
import { SpotlightCard } from "@/components/shared/spotlight-card";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TemplateChoice } from "./template-choice";
import {
  FEATURED_TEMPLATE_COUNT as featuredCount,
  RESUME_TEMPLATE_PRESETS as templates,
} from "@/lib/templates/presets";
import { editableSample, samples, writingSamples, type Example } from "@/lib/templates/samples";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { templateGrid, TemplateTile } from "./template-cover";
import { ResumeStart } from "./resume-start";

import { StartPreview } from "./start-preview";
import { TemplateSelect } from "./template-select";
import { UseTemplateButton } from "./use-template-button";
import {
  CVORY_CONTRACT_VERSION,
  type LocalResumeDocument,
  type SupportedTemplateId,
} from "@/lib/contract/contract";
import { PaperPreview } from "@/components/preview/paper-preview";
import { PaperFrame, PreviewButton } from "@/components/preview/paper-frame";
import { FieldGroup, Field } from "@/components/ui/field";
import { PaperViewer } from "@/components/preview/paper-viewer";
import {
  ExportFormatPicker,
  ResumeExportButton,
  type ExportFormat,
} from "@/components/export/resume-export-button";
import { cn } from "@/lib/utils";

const stepLayout = "scroll-mt-14 py-8 min-[821px]:scroll-mt-16 md:py-10";

function useSample(example: Example, templateId: SupportedTemplateId) {
  const [edits, setEdits] = useState<Partial<Record<Example, LocalResumeDocument>>>({});
  const [photo, setPhoto] = useState<string | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    editableSample(example)
      .then((result) => {
        if (active) setPhoto(result.basics.avatar_url);
      })
      .catch(() => {
        if (active) setPhoto("");
      });
    return () => {
      active = false;
    };
  }, [attempt, example]);
  const doc: LocalResumeDocument = {
    id: example,
    contract_version: CVORY_CONTRACT_VERSION,
    updated_at: "",
    version: 1,
    title: samples[example].basics.full_name + " · 示例稿",
    content: samples[example],
    ...edits[example],
    template_id: templateId,
  };
  const useSamplePhoto = doc.content.basics.avatar_url === samples[example].basics.avatar_url;
  const snapshot = {
    ...doc,
    title: (doc.content.basics.full_name || "简历") + " · 示例稿",
    content: {
      ...doc.content,
      basics: {
        ...doc.content.basics,
        avatar_url: useSamplePhoto ? photo || "" : doc.content.basics.avatar_url,
      },
    },
  };
  return {
    doc,
    snapshot,
    photoReady: !useSamplePhoto || !!photo,
    photoFailed: useSamplePhoto && photo === "",
    retry: () => {
      setPhoto(null);
      retry((i) => i + 1);
    },
    save: (next: LocalResumeDocument) => setEdits((old) => ({ ...old, [example]: next })),
  };
}

export function TemplateStudio() {
  const router = useRouter();
  const choice = use(TemplateChoice);
  if (!choice) throw new Error("TemplateStudio requires HomeTemplateChoice");
  const { params, templateId, setTemplateId, setWriting, tryTemplate } = choice;
  const example = params.get("example") === "graduate" ? "graduate" : "career";
  const { doc, snapshot, save, photoReady, photoFailed, retry } = useSample(example, templateId);
  const [uploading, setUploading] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("pdf");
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
      >
        <StartPreview
          uploading={uploading}
          setUploading={setUploading}
          key={example}
          doc={doc}
          save={save}
          onTemplateChange={setTemplateId}
        >
          {photoFailed ? (
            <Button className="mr-auto" variant="ghost" onClick={retry}>
              重新载入示例照
            </Button>
          ) : (
            <UseTemplateButton
              busy={!photoReady || uploading}
              templateId={templateId}
              example={example}
              sampleContent={snapshot.content}
              className="mr-auto"
              label="保存副本并继续编辑"
            />
          )}
          <Button variant="ghost" asChild className="max-[399px]:hidden">
            <a href="#templates">
              挑选模板 <ArrowDown data-icon="inline-end" />
            </a>
          </Button>
        </StartPreview>
      </ResumeStart>
      <section
        id="templates"
        aria-labelledby="templates-heading"
        data-home-step=""
        className={cn(stepLayout, "mt-4 flex flex-col justify-center gap-4 sm:gap-6")}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeading size="display" id="templates-heading" tabIndex={-1}>
            <ShinyText
              text="简历模板"
              trigger="view"
              color="var(--foreground)"
              shineColor="var(--muted-foreground)"
              speed={1.4}
            />
          </SectionHeading>
          <ToggleGroup
            type="single"
            aria-label="示例经历"
            value={example}
            onValueChange={changeExample}
            className="sm:mr-auto sm:ml-3"
          >
            <ToggleGroupItem value="career" className="mobile-control">
              职场
            </ToggleGroupItem>
            <ToggleGroupItem value="graduate" className="mobile-control">
              应届
            </ToggleGroupItem>
          </ToggleGroup>
          <Button asChild variant="ghost" size="sm" className="mobile-control">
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
              {expanded ? "收起" : `全部 ${templates.length} 款`}
              <ChevronDown data-icon="inline-end" className={cn(expanded && "rotate-180")} />
            </Link>
          </Button>
        </div>
        <AnimatedContent {...motion.showcase} threshold={0.05}>
          <ul id="template-list" aria-label="简历模板" className={templateGrid(templates.length)}>
            {templates.map((preset, index) => (
              <TemplateTile
                key={preset.id}
                hidden={!expanded && index >= featuredCount}
                onTry={tryTemplate}
                onPreview={
                  tryTemplate
                    ? undefined
                    : (id) => {
                        setTemplateId(id);
                        const destination = document.getElementById("download");
                        destination?.focus({ preventScroll: true });
                        destination?.scrollIntoView({ block: "start" });
                      }
                }
                preset={preset}
                example={example}
                href={`/templates/${preset.id}${example === "graduate" ? "?example=graduate" : ""}`}
              />
            ))}
          </ul>
        </AnimatedContent>
        <Collapsible className="flex flex-col items-start gap-3">
          <SectionHeading size="compact" id="examples-heading">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="group mobile-control">
                {sample.heading}
                <ChevronDown
                  data-icon="inline-end"
                  className="group-data-[state=open]:rotate-180"
                />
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
      <section
        id="download"
        tabIndex={-1}
        aria-labelledby="download-heading"
        data-home-step=""
        className={cn(
          stepLayout,
          "bg-muted/50 relative isolate grid grid-cols-1 content-center items-center justify-center gap-6 rounded-xl px-4 sm:px-8 md:grid-cols-[minmax(0,22rem)_minmax(0,26rem)] md:gap-16 lg:gap-28"
        )}
      >
        <SpotlightCard />
        <div className="mx-auto grid w-full max-w-sm min-w-0 gap-4 sm:gap-5">
          <SectionHeading id="download-heading" size="display">
            导出示例稿
          </SectionHeading>
          <FieldGroup>
            <Field>
              <TemplateSelect
                value={templateId}
                onValueChange={setTemplateId}
                label="导出版式"
                showPosition
                className="w-full"
              />
            </Field>
            <Field>
              <ExportFormatPicker value={format} onValueChange={setFormat} />
            </Field>
          </FieldGroup>
          {photoFailed && (
            <Button variant="outline" onClick={retry}>
              示例照加载失败，点击重试
            </Button>
          )}
          <ResumeExportButton
            disabled={!photoReady || uploading}
            snapshot={snapshot}
            format={format}
          />
          <div className="flex flex-wrap items-center justify-between">
            <Button asChild variant="ghost" className="mobile-control">
              <a href="#examples">
                <ArrowUp data-icon="inline-start" />
                返回试写
              </a>
            </Button>
            <Button asChild variant="ghost" className="mobile-control">
              <a href="#guides">
                制作指南
                <ArrowDown data-icon="inline-end" />
              </a>
            </Button>
          </div>
        </div>
        <AnimatedContent
          {...motion.showcase}
          threshold={0.12}
          className="relative mx-auto w-full max-w-60 sm:max-w-72 md:max-w-full"
        >
          <PaperFrame className="relative aspect-[210/297]">
            <div inert>
              <FadeContent {...motion.sample} key={templateId}>
                <PaperPreview content={doc.content} templateId={templateId} linkProfiles={false} />
              </FadeContent>
            </div>
            <PaperViewer title="成品预览" content={doc.content} templateId={templateId}>
              <PreviewButton label="放大成品预览" />
            </PaperViewer>
          </PaperFrame>
        </AnimatedContent>
      </section>
    </>
  );
}
