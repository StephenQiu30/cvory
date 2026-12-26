"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ArrowDown, ArrowRight, Plus } from "lucide-react";
import { PaperFrame } from "@/components/preview/paper-frame";
import { useScreenLayout } from "@/components/layout/use-screen-layout";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getLocalDraftsSnapshot,
  getLocalDraftsServerSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";
import type { Example } from "@/lib/templates/samples";
import { ResumeImportDialog } from "./resume-import-dialog";
import { TemplateSample } from "./template-sample";
import { UseTemplateButton } from "./use-template-button";

const featured = RESUME_TEMPLATE_PRESETS.slice(0, 3);

export function ResumeStart({
  example,
  templateIndex,
  onTemplateChange,
}: {
  example: Example;
  templateIndex: number;
  onTemplateChange: (index: number) => void;
}) {
  const mobile = useScreenLayout() === "mobile";
  const preset = featured[templateIndex] ?? featured[0];
  const recent = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  )[0];

  return (
    <section
      aria-labelledby="studio-title"
      className="grid items-center gap-y-7 pt-[clamp(1.5rem,16svh-4.25rem,5rem)] pb-[clamp(5rem,12svh,7rem)] min-[821px]:min-h-[clamp(32rem,78svh,50rem)] min-[821px]:grid-cols-[minmax(17rem,1fr)_2fr] min-[821px]:py-20"
    >
      <div className="mx-auto flex w-full max-w-sm min-w-0 flex-col gap-6 text-center min-[821px]:mx-0 min-[821px]:max-w-none min-[821px]:gap-8 min-[821px]:text-left">
        <div className="flex flex-col gap-4 min-[821px]:gap-6">
          <h1
            className="text-[clamp(2.25rem,10vw,3rem)] leading-[1.12] tracking-[-0.045em] min-[821px]:text-[clamp(3.25rem,4.5vw,4.25rem)] max-[820px]:[@media(min-height:45rem)]:text-[clamp(2.75rem,12vw,3rem)]"
            id="studio-title"
          >
            制作你的
            <br className="hidden min-[821px]:block [@media(min-height:45rem)]:block" />
            个人简历
          </h1>
          <p className="text-muted-foreground text-sm text-pretty">
            实时预览，免费导出 PDF、Word 和图片。
          </p>
        </div>
        <div className="flex flex-col gap-3 min-[821px]:flex-row min-[821px]:flex-wrap">
          <UseTemplateButton
            templateId={preset.id}
            prominent
            label="新建简历"
            icon={Plus}
            className="min-h-10 min-w-28"
          />
          <ResumeImportDialog defaultTemplate={preset.id} />
        </div>
        {recent && (
          <Button
            asChild
            variant="link"
            size="sm"
            className="max-w-full self-center min-[821px]:self-start"
          >
            <Link href={`/resume/${recent.id}`}>
              <span className="truncate">继续编辑「{recent.title}」</span>
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        )}
      </div>

      <Tabs
        value={preset.id}
        onValueChange={(value) => onTemplateChange(featured.findIndex((item) => item.id === value))}
        orientation={mobile ? "horizontal" : "vertical"}
        className="row-start-1 grid items-center justify-items-center gap-y-6 min-[821px]:col-start-2 min-[821px]:grid-cols-2"
      >
        <div className="row-start-2 flex flex-col items-center gap-5 min-[821px]:col-start-2 min-[821px]:row-start-1 min-[821px]:items-start">
          <TabsList
            variant="line"
            aria-label="简历版式"
            className="min-h-11 min-[821px]:min-h-48 min-[821px]:flex-col"
          >
            {featured.map((template) => (
              <TabsTrigger
                key={template.id}
                value={template.id}
                className="min-h-11 min-[821px]:min-h-15 min-[821px]:w-full min-[821px]:justify-start"
              >
                <span className="flex flex-col items-start gap-1 min-[821px]:pr-5 lg:pr-10">
                  {template.name}
                  <span className="hidden text-sm font-normal min-[821px]:inline">
                    {template.scenario}
                  </span>
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          <Button asChild variant="link" className="hidden min-[821px]:inline-flex">
            <a href="#templates">
              查看全部 {RESUME_TEMPLATE_PRESETS.length} 款模板
              <ArrowDown data-icon="inline-end" />
            </a>
          </Button>
        </div>
        {featured.map((template, index) => (
          <TabsContent
            key={template.id}
            value={template.id}
            tabIndex={-1}
            className="col-start-1 row-start-1 w-[clamp(7.75rem,18svh,11rem)] min-[821px]:w-[clamp(9.25rem,17.6vw,17rem)]"
          >
            <Link
              href={`/templates/${template.id}?example=${example}`}
              aria-label={`预览${template.name}简历`}
              className="group focus-visible:ring-ring relative isolate block aspect-[210/297] focus-visible:ring-2 focus-visible:ring-offset-4"
            >
              <PaperFrame
                aria-hidden
                className="absolute inset-0 -z-10 -translate-x-[17%] -rotate-[10deg] overflow-hidden shadow-lg motion-safe:transition-transform motion-safe:group-hover:-rotate-[14deg]"
              >
                <TemplateSample
                  priority
                  preset={featured[(index + 1) % featured.length]}
                  example={example}
                />
              </PaperFrame>
              <PaperFrame
                aria-hidden
                className="absolute inset-0 -z-10 translate-x-[17%] rotate-[10deg] overflow-hidden shadow-lg motion-safe:transition-transform motion-safe:group-hover:rotate-[14deg]"
              >
                <TemplateSample
                  priority
                  preset={featured[(index + 2) % featured.length]}
                  example={example}
                />
              </PaperFrame>
              <PaperFrame className="shadow-xl">
                <TemplateSample preset={template} example={example} priority={index === 0} />
              </PaperFrame>
            </Link>
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
