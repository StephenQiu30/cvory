"use client";
import { useEffect, useState } from "react";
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

import { UseTemplateButton } from "./use-template-button";
import { TemplateSample } from "./template-sample";
import {
  RESUME_TEMPLATE_PRESETS,
  TEMPLATE_CATEGORY_FILTERS,
  type TemplateCategory,
} from "@/lib/templates/presets";

export function TemplateGallery() {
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
      className="@container min-w-0 scroll-mt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="template-heading" className="sr-only">
          从模板新建
        </h3>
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
        className="mt-4 grid items-start gap-x-5 gap-y-7 @min-[36rem]:grid-cols-2 @min-[55rem]:grid-cols-3"
      >
        {visiblePresets.map((preset) => {
          const detailHref = `/templates/${preset.id}?from=resumes`;
          return (
            <Item variant="default" key={preset.id} role="listitem" className="min-w-0">
              <ItemHeader>
                <Link
                  href={detailHref}
                  onNavigate={() => rememberTemplate(preset.id)}
                  tabIndex={-1}
                  aria-label={`放大${preset.name}纸样`}
                  className="bg-muted group/sample block aspect-[1.4] w-full overflow-hidden rounded-xl px-[7%] pt-[6%] @min-[55rem]:aspect-[1.1]"
                >
                  <div className="shadow-md motion-safe:transition-transform motion-safe:group-hover/sample:-translate-y-1">
                    <TemplateSample preset={preset} />
                  </div>
                </Link>
              </ItemHeader>
              <ItemContent className="basis-full">
                <div className="flex flex-wrap items-center gap-2">
                  <ItemTitle role="heading" aria-level={3}>
                    {preset.name}
                  </ItemTitle>
                  <Badge variant="secondary">{preset.badge}</Badge>
                </div>
                <ItemDescription>
                  {preset.tagline} · {preset.scenario.split(" · ")[0]}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <UseTemplateButton templateId={preset.id} />
                <Button asChild variant="ghost">
                  <Link
                    id={preset.id}
                    href={detailHref}
                    onNavigate={() => rememberTemplate(preset.id)}
                    aria-label={`预览与排版：${preset.name}`}
                  >
                    预览与排版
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
