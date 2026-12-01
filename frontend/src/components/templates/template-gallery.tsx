"use client";
import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemHeader,
  ItemTitle,
} from "@/components/ui/item";
import { cn } from "@/lib/utils";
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
        <Link href={`/resume/${latest.id}`}>继续编辑</Link>
      </Button>
    )
  );
}

export function TemplateGallery({ source = "home" }: { source?: "home" | "resumes" }) {
  const inWorkspace = source === "resumes";
  useEffect(() => {
    function focusReturnedCard() {
      const link = document.getElementById(window.location.hash.slice(1));
      if (link instanceof HTMLAnchorElement && link.closest("#templates")) link.focus();
    }
    focusReturnedCard();
    window.addEventListener("hashchange", focusReturnedCard);
    window.addEventListener("pageshow", focusReturnedCard);
    return () => {
      window.removeEventListener("hashchange", focusReturnedCard);
      window.removeEventListener("pageshow", focusReturnedCard);
    };
  }, []);
  function rememberTemplate(id: string) {
    window.history.replaceState(window.history.state, "", `#${id}`);
  }
  return (
    <section
      id="templates"
      tabIndex={-1}
      aria-labelledby="template-heading"
      className={
        inWorkspace ? "@container min-w-0 scroll-mt-6" : "@container scroll-mt-6 py-8 md:py-12"
      }
    >
      <h2
        id="template-heading"
        className={inWorkspace ? "sr-only" : "text-2xl font-semibold tracking-tight md:text-3xl"}
      >
        {inWorkspace ? "从模板新建" : "免费简历模板"}
      </h2>
      {!inWorkspace && (
        <ItemDescription className="mt-2">用同一份示例简历，比较三种版式。</ItemDescription>
      )}
      <ItemGroup
        aria-labelledby="template-heading"
        className={cn(
          "mt-6 grid items-start gap-x-6 gap-y-9",
          inWorkspace ? "@min-[29rem]:grid-cols-2" : "md:grid-cols-3"
        )}
      >
        {RESUME_TEMPLATE_PRESETS.map((preset) => {
          const detailHref = `/templates/${preset.id}${inWorkspace ? "?from=resumes" : ""}`;
          return (
            <Item
              variant={inWorkspace ? "outline" : "default"}
              key={preset.id}
              role="listitem"
              className={cn("min-w-0", inWorkspace && "w-full max-w-[19rem] justify-self-center")}
            >
              <ItemHeader>
                <Link
                  href={detailHref}
                  onNavigate={() => rememberTemplate(preset.id)}
                  tabIndex={-1}
                  aria-label={`放大${preset.name}纸样`}
                  className={cn(
                    "block w-full overflow-hidden rounded-sm",
                    inWorkspace ? "aspect-[7/8]" : "bg-muted aspect-[7/5] px-[8%] pt-[7%]"
                  )}
                >
                  <TemplateSample preset={preset} />
                </Link>
              </ItemHeader>
              <ItemContent className="basis-full">
                <ItemTitle role="heading" aria-level={3}>
                  {preset.name}
                </ItemTitle>
                <ItemDescription>{preset.tagline}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <UseTemplateButton templateId={preset.id} />
                <Button asChild variant="ghost">
                  <Link
                    id={preset.id}
                    href={detailHref}
                    onNavigate={() => rememberTemplate(preset.id)}
                    aria-label={`查看纸样：${preset.name}`}
                  >
                    查看纸样
                  </Link>
                </Button>
              </ItemActions>
            </Item>
          );
        })}
      </ItemGroup>
    </section>
  );
}
