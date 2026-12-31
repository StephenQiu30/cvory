"use client";

import { Heading } from "@/components/ui/typeset";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { templateGrid, TemplateTile } from "./template-cover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  RESUME_TEMPLATE_PRESETS,
  TEMPLATE_CATEGORY_FILTERS,
  type TemplateCategory,
} from "@/lib/templates/presets";

export function TemplateGallery() {
  const [category, setCategory] = useState<"all" | TemplateCategory>("all");

  useEffect(() => {
    let frame = 0;
    function focusReturnedCard() {
      // Let route and fragment focus settle before restoring the card link.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const tile = document.getElementById(window.location.hash.slice(1));
        if (!tile?.closest("#templates")) return;
        const active = document.activeElement;
        if (active === document.body || active === tile || active?.id === "main-content") {
          tile.querySelector("a")?.focus({ preventScroll: true });
        }
      });
    }
    focusReturnedCard();
    window.addEventListener("hashchange", focusReturnedCard);
    window.addEventListener("pageshow", focusReturnedCard);
    return () => {
      cancelAnimationFrame(frame);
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
      className="min-w-0 scroll-mt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading as="h2" id="template-heading" className="sr-only">
          从模板新建
        </Heading>
        <ToggleGroup
          type="single"
          size="sm"
          className="max-w-full flex-wrap max-[821px]:[&_button]:min-h-11"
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
      <ul
        aria-labelledby="template-heading"
        className={cn(
          "mt-6",
          templateGrid(visiblePresets.length),
          category !== "all" && "md:grid-cols-4"
        )}
      >
        {visiblePresets.map((preset) => (
          <TemplateTile
            key={preset.id}
            inLibrary
            preset={preset}
            href={`/templates/${preset.id}?from=resumes`}
            onNavigate={() => rememberTemplate(preset.id)}
          />
        ))}
      </ul>
    </section>
  );
}
