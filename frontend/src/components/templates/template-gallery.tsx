"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { UseTemplateButton } from "./use-template-button";
import { samples } from "@/lib/templates/samples";
import { PaperPreview } from "@/components/preview/paper-preview";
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
          className="max-w-full flex-wrap"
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
      <div
        role="list"
        aria-labelledby="template-heading"
        className="mt-4 grid min-w-0 gap-4 @min-[36rem]:grid-cols-2 @min-[55rem]:grid-cols-3"
      >
        {visiblePresets.map((preset) => {
          const detailHref = `/templates/${preset.id}?from=resumes`;
          return (
            <Card key={preset.id} role="listitem" className="min-w-0">
              <CardHeader>
                <CardTitle role="heading" aria-level={3}>
                  {preset.name}
                </CardTitle>
                <CardDescription>
                  {preset.tagline} · {preset.scenario.split(" · ")[0]}
                </CardDescription>
                <CardAction>
                  <Badge variant="secondary">{preset.badge}</Badge>
                </CardAction>
              </CardHeader>
              <CardContent>
                <div className="bg-muted/50 relative aspect-[4/3] w-full overflow-hidden rounded-lg border p-4 pb-0">
                  <div className="shadow-sm" inert aria-hidden>
                    <PaperPreview
                      content={samples.career}
                      templateId={preset.id}
                      linkProfiles={false}
                      placeholder={<TemplateSample preset={preset} />}
                    />
                  </div>
                  <Link
                    href={detailHref}
                    onNavigate={() => rememberTemplate(preset.id)}
                    tabIndex={-1}
                    aria-label={`放大${preset.name}纸样`}
                    className="focus-visible:ring-ring absolute inset-0 rounded-lg focus-visible:ring-2 focus-visible:ring-inset"
                  />
                </div>
              </CardContent>
              <CardFooter className="mt-auto justify-between gap-2">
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
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
