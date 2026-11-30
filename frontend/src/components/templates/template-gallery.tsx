"use client";
import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BasicLayout, PageHeader } from "@/components/layout/basic-layout";
import { PaperPreview } from "@/components/preview/paper-preview";
import { Button } from "@/components/ui/button";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import {
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
import { FICTIONAL_SAMPLE_RESUME, RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

export function TemplateGallery() {
  const [latest] = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  useEffect(() => {
    const link = document.getElementById(window.location.hash.slice(1));
    if (link instanceof HTMLAnchorElement && link.closest("#templates")) {
      link.focus();
    }
  }, []);

  function rememberTemplate(id: string) {
    window.history.replaceState(window.history.state, "", `#${id}`);
  }

  return (
    <BasicLayout currentPage="/">
      <PageHeader
        title="免费制作求职简历"
        description="挑选极简模板，填写经历，免费下载 PDF、Word 或 PNG。"
        action={
          latest && (
            <Button asChild variant="secondary">
              <Link href={`/resume/${latest.id}`}>
                继续编辑
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          )
        }
      />
      <section
        id="templates"
        aria-label="免费极简模板列表"
        className="grid items-start gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3"
      >
        {RESUME_TEMPLATE_PRESETS.map((preset) => (
          <article key={preset.id} className="group grid min-w-0 gap-4">
            <header className="grid gap-1">
              <h2 className="font-medium">{preset.name}</h2>
              <p className="text-muted-foreground text-sm">{preset.tagline}</p>
            </header>
            <Link
              href={`/templates/${preset.id}`}
              onNavigate={() => rememberTemplate(preset.id)}
              tabIndex={-1}
              aria-label={`放大${preset.name}纸样`}
              className="bg-muted outline-border block p-4 -outline-offset-1 group-has-[a:focus-visible]:outline group-has-[a:hover]:outline"
            >
              <PaperPreview
                templateId={preset.id}
                content={FICTIONAL_SAMPLE_RESUME.content}
                linkProfiles={false}
              />
            </Link>
            <div className="flex gap-2">
              <UseTemplateButton templateId={preset.id} />
              <Button asChild variant="ghost">
                <Link
                  id={preset.id}
                  href={`/templates/${preset.id}`}
                  onNavigate={() => rememberTemplate(preset.id)}
                  aria-label={`查看纸样：${preset.name}`}
                >
                  查看纸样
                </Link>
              </Button>
            </div>
          </article>
        ))}
      </section>
    </BasicLayout>
  );
}
