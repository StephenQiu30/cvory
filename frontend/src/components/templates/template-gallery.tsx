"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { UseTemplateButton } from "./use-template-button";
import { TemplateSample } from "./template-sample";
import {
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
import {
  RESUME_TEMPLATE_PRESETS,
  TEMPLATE_CATEGORY_FILTERS,
  type TemplateCategory,
} from "@/lib/templates/presets";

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
  const [category, setCategory] = useState<"all" | TemplateCategory>("all");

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

  const visiblePresets =
    category === "all"
      ? RESUME_TEMPLATE_PRESETS
      : RESUME_TEMPLATE_PRESETS.filter((preset) => preset.category === category);

  return (
    <section
      id="templates"
      tabIndex={-1}
      aria-labelledby="template-heading"
      className={
        inWorkspace ? "@container min-w-0 scroll-mt-6" : "@container scroll-mt-6 py-8 md:py-12"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="template-heading"
          className={inWorkspace ? "sr-only" : "text-2xl font-semibold tracking-tight md:text-3xl"}
        >
          {inWorkspace ? "从模板新建" : "免费简历模板"}
        </h2>
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={category}
          aria-label="按版式筛选模板"
          onValueChange={(value) => {
            if (value) setCategory(value as "all" | TemplateCategory);
          }}
        >
          {TEMPLATE_CATEGORY_FILTERS.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value}>
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <ItemGroup
        aria-labelledby="template-heading"
        className={cn(
          "mt-6 grid items-start gap-x-6 gap-y-9",
          inWorkspace ? "@min-[29rem]:grid-cols-2" : "md:grid-cols-3"
        )}
      >
        {visiblePresets.map((preset) => {
          const detailHref = `/templates/${preset.id}${inWorkspace ? "?from=resumes" : ""}`;
          return (
            <Item variant="default" key={preset.id} role="listitem" className="min-w-0">
              <ItemHeader>
                <Link
                  href={detailHref}
                  onNavigate={() => rememberTemplate(preset.id)}
                  tabIndex={-1}
                  aria-label={`放大${preset.name}纸样`}
                  className="bg-muted block aspect-[7/5] w-full overflow-hidden rounded-sm px-[8%] pt-[7%]"
                >
                  <TemplateSample preset={preset} />
                </Link>
              </ItemHeader>
              <ItemContent className="basis-full">
                <div className="flex flex-wrap items-center gap-2">
                  <ItemTitle role="heading" aria-level={3}>
                    {preset.name}
                  </ItemTitle>
                  <Badge variant="secondary">{preset.badge}</Badge>
                </div>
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
