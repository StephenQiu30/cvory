"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { SectionHeading } from "@/components/layout/headings";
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
import { PaperViewer } from "@/components/preview/paper-viewer";
import {
  ExportFormatPicker,
  ResumeExportButton,
  type ExportFormat,
} from "@/components/export/resume-export-button";
import styles from "./landing.module.css";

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
  const snapshot = {
    ...doc,
    title: (doc.content.basics.full_name || "简历") + " · 示例稿",
    content: { ...doc.content, basics: { ...doc.content.basics, avatar_url: photo || "" } },
  };
  return {
    doc,
    snapshot,
    photo,
    retry: () => {
      setPhoto(null);
      retry((i) => i + 1);
    },
    save: (next: LocalResumeDocument) => setEdits((old) => ({ ...old, [example]: next })),
  };
}

export function TemplateStudio() {
  const router = useRouter();
  const params = useSearchParams();
  const example = params.get("example") === "graduate" ? "graduate" : "career";
  const choice = use(TemplateChoice);
  if (!choice) throw new Error("TemplateStudio requires HomeTemplateChoice");
  const { templateId, setTemplateId, setWriting, tryTemplate } = choice;
  const { doc, snapshot, save, photo, retry } = useSample(example, templateId);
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
        <StartPreview key={example} doc={doc} save={save} onTemplateChange={setTemplateId} />
        <div className="flex flex-wrap items-center justify-between gap-2 py-4 max-sm:[&>span]:hidden">
          <span className={styles.caption}>01 / 03　试写经历</span>
          {photo ? (
            <UseTemplateButton
              templateId={templateId}
              example={example}
              sampleContent={snapshot.content}
              className="mr-auto"
              label="保存副本并继续编辑"
            />
          ) : (
            <Button disabled={photo === null} onClick={retry}>
              {photo === null ? "载入示例照…" : "重新载入示例照"}
            </Button>
          )}
          <Button variant="ghost" asChild>
            <a href="#templates">
              挑选模板 <ArrowDown />
            </a>
          </Button>
        </div>
      </ResumeStart>
      <section id="templates" aria-labelledby="templates-heading" className={styles.stage}>
        <div className={styles.caption}>02 / 03　选择版式</div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeading
            size="display"
            className={styles.heading}
            id="templates-heading"
            tabIndex={-1}
          >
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
              {expanded ? "收起" : `全部 ${templates.length} 款`}
              <ChevronDown data-icon="inline-end" className={expanded ? "rotate-180" : undefined} />
            </Link>
          </Button>
        </div>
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
      <section
        id="download"
        tabIndex={-1}
        aria-labelledby="download-heading"
        className={styles.finish}
      >
        <div className="grid min-w-0 gap-5">
          <div className={styles.caption}>03 / 03　检查成品</div>
          <SectionHeading id="download-heading" className={styles.heading}>
            导出示例稿
          </SectionHeading>
          <TemplateSelect
            value={templateId}
            onValueChange={setTemplateId}
            label="导出版式"
            showPosition
            className="w-full"
          />
          <ExportFormatPicker value={format} onValueChange={setFormat} />
          {photo === "" && (
            <Button variant="outline" onClick={retry}>
              示例照加载失败，点击重试
            </Button>
          )}
          <ResumeExportButton disabled={!photo} snapshot={snapshot} format={format} />
          <div className="flex flex-wrap items-center justify-between">
            <Button asChild variant="ghost">
              <a href="#examples">
                <ArrowUp />
                返回试写
              </a>
            </Button>
            <Button asChild variant="ghost">
              <a href="#guides">
                制作指南
                <ArrowDown />
              </a>
            </Button>
          </div>
        </div>
        <PaperViewer title="成品预览" content={doc.content} templateId={templateId}>
          <button type="button" aria-label="放大成品预览" className={styles.result}>
            <div inert>
              <PaperPreview content={doc.content} templateId={templateId} linkProfiles={false} />
            </div>
          </button>
        </PaperViewer>
      </section>
    </>
  );
}
