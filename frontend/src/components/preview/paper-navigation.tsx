"use client";

import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PaperPageMetrics } from "@/lib/templates/smart-one-page";

export type PagePosition = readonly [number | undefined, (page: number) => void];

// A newly chosen entry takes precedence over the page visited in another view.
export function usePagePosition(sectionId: string, itemId?: string): PagePosition {
  const [last, setLast] = useState<{ sectionId: string; itemId?: string; page: number }>();
  const remember = useCallback(
    (page: number) => {
      setLast((prev) =>
        prev?.sectionId === sectionId && prev.itemId === itemId && prev.page === page
          ? prev
          : { sectionId, itemId, page }
      );
    },
    [sectionId, itemId]
  );
  return [
    last?.sectionId === sectionId && last.itemId === itemId ? last.page : undefined,
    remember,
  ];
}

function jump(viewport: HTMLDivElement, page: number) {
  const paper = viewport.querySelector<HTMLElement>("[data-paper-preview]");
  const gap = paper?.querySelector<HTMLElement>('[data-page-number="' + page + '"]');
  // Keep the whole page label visible, except in the single-page thumbnail.
  viewport.scrollTop = gap
    ? gap.offsetTop +
      (viewport.inert ? gap.offsetHeight : parseFloat(getComputedStyle(viewport).paddingTop))
    : 0;
}

// Page position belongs to the open editor, never to the saved résumé.
export function usePaperPages(active: boolean, position?: PagePosition) {
  const viewport = useRef<HTMLDivElement>(null);
  const local = useState(1);
  const [saved, setPage] = position ?? local;
  const [metrics, setMetrics] = useState<PaperPageMetrics>();
  const count = active && !metrics?.estimated ? metrics?.pageCount : undefined;

  const page = Math.min(count ?? 1, saved ?? 1);
  const restorePage = useEffectEvent((element: HTMLDivElement) => {
    if (page > 1) jump(element, page);
    if (saved && saved > page) setPage(page);
  });
  useLayoutEffect(() => {
    const element = viewport.current;
    const paper = element?.querySelector<HTMLElement>("[data-paper-preview]");
    if (!element || !paper || !count) return;
    let stride = 0;
    const read = () => {
      if (!stride || element.scrollHeight <= element.clientHeight) return;
      const middle = element.scrollTop + Math.min(element.clientHeight, stride) / 2;
      const atEnd = element.scrollTop + element.clientHeight >= element.scrollHeight - 1;
      setPage(atEnd ? count : Math.min(count, 1 + Math.floor(middle / stride)));
    };
    const observer = new ResizeObserver(() => {
      const gap = paper.querySelector<HTMLElement>("[data-page-number]");
      stride = gap ? gap.offsetTop + gap.offsetHeight : 0;
      if (count === 1) setPage(1);
      else if (stride) {
        restorePage(element);
        read();
      }
    });
    observer.observe(paper);
    element.addEventListener("scroll", read, { passive: true });
    return () => {
      element.removeEventListener("scroll", read);
      observer.disconnect();
    };
  }, [count, setPage]);

  function goTo(next: number) {
    if (!viewport.current || !count || next < 1 || next > count) return;
    jump(viewport.current, next);
    setPage(next);
  }
  return { viewport, metrics, setMetrics, navigation: { metrics, page, goTo } };
}

export function PaperNavigation({
  metrics,
  page,
  goTo,
}: ReturnType<typeof usePaperPages>["navigation"]) {
  if (!metrics || metrics.estimated || metrics.pageCount < 2) {
    return (
      <span className="text-muted-foreground text-xs">
        A4 · {metrics?.estimated ? "预计" : ""}
        {metrics?.pageCount ?? "…"} 页
      </span>
    );
  }
  const total = metrics.pageCount;
  return (
    <div
      role="group"
      aria-label="简历翻页"
      className="flex shrink-0 items-center gap-1 text-sm tabular-nums"
    >
      <Button
        variant="ghost"
        size="icon"
        className="max-[821px]:size-11"
        aria-label="上一页"
        disabled={page <= 1}
        onClick={() => goTo(page - 1)}
      >
        <ChevronLeft />
      </Button>
      <span role="status" aria-atomic="true" className="text-foreground">
        <span className="sr-only">
          第 {page} 页，共 {total} 页
        </span>
        <span aria-hidden="true">
          {page} / {total}
        </span>
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="max-[821px]:size-11"
        aria-label="下一页"
        disabled={page >= total}
        onClick={() => goTo(page + 1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
