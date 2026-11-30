"use client";
import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UseTemplateButton } from "./use-template-button";
import { TemplateSample } from "./template-sample";
import {
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

export function ContinueDraft() {
  const [latest] = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  return (
    latest && (
      <Button asChild variant="ghost">
        <Link href={`/resume/${latest.id}`}>
          继续编辑
          <ArrowRight data-icon="inline-end" />
        </Link>
      </Button>
    )
  );
}

export function TemplateGallery() {
  useEffect(() => {
    const link = document.getElementById(window.location.hash.slice(1));
    if (link instanceof HTMLAnchorElement && link.closest("#templates")) link.focus();
  }, []);
  function rememberTemplate(id: string) {
    window.history.replaceState(window.history.state, "", `#${id}`);
  }
  return (
    <section
      id="templates"
      aria-labelledby="template-heading"
      className="scroll-mt-6 border-t py-8 md:py-12"
    >
      <h2 id="template-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">
        免费简历模板
      </h2>
      <p className="text-muted-foreground mt-2 text-sm">用同一份示例简历，比较三种版式。</p>
      <div className="mt-6 grid items-start gap-x-6 gap-y-9 md:grid-cols-3">
        {RESUME_TEMPLATE_PRESETS.map((preset) => (
          <article key={preset.id} className="group grid min-w-0 gap-4">
            <Link
              href={`/templates/${preset.id}`}
              onNavigate={() => rememberTemplate(preset.id)}
              tabIndex={-1}
              aria-label={`放大${preset.name}纸样`}
              className="bg-muted/65 outline-border block aspect-[7/5] overflow-hidden px-[8%] pt-[7%] group-has-[a:focus-visible]:outline group-has-[a:hover]:outline"
            >
              <div className="border bg-white">
                <TemplateSample preset={preset} />
              </div>
            </Link>
            <header className="grid gap-1">
              <h3 className="text-lg font-semibold">{preset.name}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{preset.tagline}</p>
            </header>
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
      </div>
    </section>
  );
}
