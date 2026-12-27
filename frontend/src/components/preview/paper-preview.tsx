"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ResumePaper } from "./resume-paper";
import {
  A4_HEIGHT_PX,
  A4_WIDTH_PX,
  calculatePageMetrics,
  type PaperPageMetrics,
} from "@/lib/templates/smart-one-page";
import { cn } from "@/lib/utils";

// Page chrome stays in screen pixels, independent of A4 zoom.
const PAGE_GAP = 20;

/** Keep a single selection target even if its entry flows over a page break. */
export function revealSelection(root: HTMLElement | null) {
  const selected = root?.querySelector<HTMLElement>("[data-selected]");
  if (!selected) return;
  selected.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
}

function measurePages(article: HTMLElement, scale: number): PaperPageMetrics {
  const wrapped = CSS.supports("column-wrap", "wrap");
  const gutter = PAGE_GAP / scale;
  const stride = A4_HEIGHT_PX + gutter;
  const height = article.offsetHeight;
  const css = getComputedStyle(article);
  const padding = parseFloat(css.paddingTop) + parseFloat(css.paddingBottom);
  const metrics = wrapped
    ? {
        pageCount: Math.max(1, Math.ceil((height + gutter - 1) / stride)),
        overflowPx: Math.max(0, Math.round(height - A4_HEIGHT_PX)),
        contentHeightPx: height,
      }
    : calculatePageMetrics(height, padding);
  if (metrics.pageCount === 1) return metrics;
  const pageEnd = article.getBoundingClientRect().top + A4_HEIGHT_PX * scale;
  const crossing = [...article.querySelectorAll("section")].find((section) =>
    Array.from(section.getClientRects()).some((rect) => rect.bottom > pageEnd + 1)
  );
  return {
    ...metrics,
    estimated: !wrapped,
    nextSection: crossing?.querySelector("h3")?.textContent || undefined,
  };
}

/** Scale the finished A4 layout. Changing zoom must never influence line breaks. */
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
  const [scale, setScale] = useState(0);
  const [bounds, setBounds] = useState({ pages: 1, height: A4_HEIGHT_PX, estimated: false });
  const notify = useRef(onPageMetricsChange);
  useLayoutEffect(() => {
    notify.current = onPageMetricsChange;
  }, [onPageMetricsChange]);

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = () => {
      const width = element.getBoundingClientRect().width;
      if (width > 0) setScale(width / A4_WIDTH_PX);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const article = paper.current?.querySelector("article");
    if (!article || !scale || !fullPage) return;
    const measure = () => {
      const next = measurePages(article, scale);
      const height = next.estimated
        ? Math.max(next.contentHeightPx, A4_HEIGHT_PX)
        : next.pageCount * A4_HEIGHT_PX;
      const estimated = !!next.estimated;
      setBounds((prev) =>
        prev.pages === next.pageCount && prev.height === height && prev.estimated === estimated
          ? prev
          : { pages: next.pageCount, height, estimated }
      );
      notify.current?.(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(article);
    // The page box may keep its height even if different lines move to page two.
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [scale, props.content, props.templateId, fullPage]);

  useLayoutEffect(() => {
    if (focusItem && scale) revealSelection(host.current);
  }, [focusItem, scale, fullPage, bounds.pages]);
  return (
    <div
      ref={host}
      data-paper-preview=""
      data-page-count={fullPage ? bounds.pages : undefined}
      className={cn(
        "relative w-full min-w-0 bg-white",
        fullPage && "aspect-[210/297] overflow-clip print:aspect-auto print:overflow-visible"
      )}
      style={
        fullPage && scale
          ? {
              height:
                bounds.height * scale + (bounds.estimated ? 0 : (bounds.pages - 1) * PAGE_GAP),
            }
          : undefined
      }
    >
      {fullPage && !scale ? (
        placeholder
      ) : (
        <div
          ref={paper}
          data-paginate={fullPage ? "" : undefined}
          className={cn(
            fullPage
              ? "absolute top-0 left-0 w-[210mm] origin-top-left print:static print:transform-none"
              : "w-full [&>article]:p-4"
          )}
          style={
            fullPage
              ? ({
                  "--page-gutter": PAGE_GAP / scale + "px",
                  transform: `scale(${scale})`,
                } as CSSProperties)
              : undefined
          }
        >
          <ResumePaper {...props} reading={!fullPage} />
        </div>
      )}
      {showPageBreaks &&
        fullPage &&
        scale > 0 &&
        !bounds.estimated &&
        Array.from({ length: bounds.pages - 1 }, (_, index) => (
          <div
            key={index}
            data-page-number={index + 2}
            aria-hidden="true"
            className="bg-secondary text-secondary-foreground pointer-events-none absolute inset-x-0 flex items-center justify-center text-xs tabular-nums print:hidden"
            style={{ top: (index + 1) * A4_HEIGHT_PX * scale + index * PAGE_GAP, height: PAGE_GAP }}
          >
            第 {index + 2} 页
          </div>
        ))}
    </div>
  );
}
