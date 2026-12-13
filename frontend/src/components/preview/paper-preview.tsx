"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ResumePaper } from "@/components/preview/resume-paper";
import {
  A4_HEIGHT_PX,
  A4_WIDTH_PX,
  calculatePageMetrics,
  type PaperPageMetrics,
} from "@/lib/templates/smart-one-page";
import { cn } from "@/lib/utils";

/** Keep print-width wrapping for sheets. The compact editor view reflows text on phones. */
export function PaperPreview({
  fullPage = true,
  showPageBreaks = fullPage,
  onPageMetricsChange,
  placeholder,
  focusItem,
  ...props
}: ComponentProps<typeof ResumePaper> & {
  readonly fullPage?: boolean;
  readonly showPageBreaks?: boolean;
  readonly onPageMetricsChange?: (metrics: PaperPageMetrics) => void;
  readonly placeholder?: ReactNode;
  readonly focusItem?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const latestOnMetrics = useRef(onPageMetricsChange);
  const [scale, setScale] = useState<number | null>(null);
  const [pageInset, setPageInset] = useState(0);
  const [metrics, setMetrics] = useState<PaperPageMetrics>({
    pageCount: 1,
    contentHeightPx: 0,
    overflowPx: 0,
  });

  useLayoutEffect(() => {
    latestOnMetrics.current = onPageMetricsChange;
  }, [onPageMetricsChange]);

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = () => {
      if (element.clientWidth) setScale(element.clientWidth / A4_WIDTH_PX);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (scale === null) return;
    const container = paper.current;
    if (!container) return;
    const article = container.querySelector("article");
    if (!article) return;

    const measureArticle = () => {
      // Only compute A4 page breaks when the paper is laid out at 210mm width (>= ~750px).
      if (container.offsetWidth < 750) return;
      const css = getComputedStyle(article);
      const inset = parseFloat(css.paddingTop) + parseFloat(css.paddingBottom);
      setPageInset(inset);
      const next = calculatePageMetrics(article.offsetHeight, inset);
      setMetrics((prev) => {
        if (
          prev.pageCount === next.pageCount &&
          Math.abs(prev.contentHeightPx - next.contentHeightPx) < 1
        ) {
          return prev;
        }
        return next;
      });
      latestOnMetrics.current?.(next);
    };

    measureArticle();
    const observer = new ResizeObserver(measureArticle);
    observer.observe(article);
    return () => observer.disconnect();
  }, [scale, props.content, props.templateId, fullPage]);

  const positioned = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (!focusItem || scale === null || !paper.current || positioned.current === focusItem) return;
    const row = paper.current.querySelector<HTMLElement>(
      '[data-resume-item="' + CSS.escape(focusItem) + '"]'
    );
    if (row) {
      row.scrollIntoView({ block: "center", behavior: "instant" });
      positioned.current = focusItem;
    }
  }, [focusItem, scale, props.content]);

  const pageCount = metrics.pageCount;

  return (
    <div
      ref={host}
      className={cn("w-full min-w-0 bg-white", fullPage && pageCount === 1 && "aspect-[210/297]")}
      data-paper-preview=""
      data-page-count={pageCount}
    >
      {scale === null ? (
        placeholder
      ) : (
        <div
          ref={paper}
          className={cn(
            "relative w-[210mm] [zoom:var(--paper-zoom)] bg-white print:[zoom:1]",
            fullPage ? "min-h-[297mm]" : "max-sm:w-full max-sm:[zoom:1] max-sm:[&>article]:p-4"
          )}
          style={
            {
              "--paper-zoom": scale,
              minHeight: fullPage ? `${pageCount * A4_HEIGHT_PX}px` : undefined,
            } as CSSProperties
          }
        >
          <ResumePaper {...props} />
          {showPageBreaks &&
            pageCount > 1 &&
            Array.from({ length: pageCount - 1 }, (_, index) => {
              const pageNumber = index + 1;
              return (
                <div
                  key={pageNumber}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 z-10 flex items-center print:hidden"
                  style={{
                    top: `${pageNumber * A4_HEIGHT_PX - (pageNumber - 1) * pageInset}px`,
                    transform: "translateY(-50%)",
                  }}
                >
                  <div className="border-border/80 flex-1 border-t border-dashed" />
                  <span className="bg-muted text-muted-foreground mx-3 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums shadow-xs">
                    预计第 {pageNumber} 页结束 · 第 {pageNumber + 1} 页
                  </span>
                  <div className="border-border/80 flex-1 border-t border-dashed" />
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}
