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

const gutter = 18;
const stride = A4_HEIGHT_PX + gutter;

/** Keep a single selection target even if its entry flows over a page break. */
export function revealSelection(root: HTMLElement | null) {
  const selected = root?.querySelector<HTMLElement>("[data-selected]");
  if (!selected) return;
  selected.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
}

function measurePages(article: HTMLElement, scale: number): PaperPageMetrics {
  const wrapped = CSS.supports("column-wrap", "wrap");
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
  const [bounds, setBounds] = useState({ pages: 1, height: A4_HEIGHT_PX, extra: false });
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
        : next.pageCount * stride - gutter;
      let output = next;
      // Page guides describe the editing canvas. Fit and export need the count
      // of the finished document, which may be shorter by entire sections.
      if (
        notify.current &&
        next.pageCount > 1 &&
        props.showPlaceholders &&
        article.querySelector("[data-paper-placeholder]")
      ) {
        article.dataset.outputOnly = "";
        try {
          output = measurePages(article, scale);
        } finally {
          delete article.dataset.outputOnly;
        }
      }
      const extra = next.pageCount > output.pageCount;
      setBounds((prev) =>
        prev.pages === next.pageCount && prev.height === height && prev.extra === extra
          ? prev
          : { pages: next.pageCount, height, extra }
      );
      notify.current?.(output);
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
  }, [
    scale,
    props.content,
    props.templateId,
    props.showPlaceholders,
    props.selection?.sectionId,
    props.selection?.itemId,
    fullPage,
  ]);

  useLayoutEffect(() => {
    if (focusItem && scale) revealSelection(host.current);
  }, [focusItem, scale, fullPage]);
  return (
    <div
      ref={host}
      data-paper-preview=""
      data-page-count={fullPage ? bounds.pages : undefined}
      className={cn(
        "relative w-full min-w-0 bg-white",
        fullPage && "aspect-[210/297] overflow-clip print:aspect-auto print:overflow-visible"
      )}
      style={fullPage && scale ? { height: bounds.height * scale } : undefined}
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
              : "w-full [&>article]:p-5"
          )}
          style={
            fullPage
              ? ({ "--page-gutter": gutter + "px", transform: `scale(${scale})` } as CSSProperties)
              : undefined
          }
        >
          <ResumePaper {...props} />
          {showPageBreaks &&
            bounds.pages > 1 &&
            Array.from({ length: bounds.pages - 1 }, (_, index) => (
              <div
                key={index}
                data-page-number={index + 2}
                aria-hidden="true"
                className="bg-muted text-muted-foreground pointer-events-none absolute inset-x-0 hidden items-center justify-center text-xs tabular-nums supports-[column-wrap:wrap]:flex print:hidden"
                style={{ top: (index + 1) * stride - gutter, height: gutter }}
              >
                {bounds.extra && "编辑预览（含占位） · "}
                {index + 2} / {bounds.pages}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
