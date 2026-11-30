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
import { cn } from "@/lib/utils";

const A4_WIDTH_PX = (210 * 96) / 25.4;

/** Keep print-width wrapping for sheets. The compact editor view reflows text on phones. */
export function PaperPreview({
  fullPage = true,
  placeholder,
  ...props
}: ComponentProps<typeof ResumePaper> & {
  readonly fullPage?: boolean;
  readonly placeholder?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);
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

  return (
    <div
      ref={host}
      className={cn("w-full min-w-0 bg-white", fullPage && "aspect-[210/297]")}
      data-paper-preview=""
    >
      {scale === null ? (
        placeholder
      ) : (
        <div
          className={cn(
            "w-[210mm] [zoom:var(--paper-zoom)] bg-white print:[zoom:1]",
            fullPage ? "min-h-[297mm]" : "max-sm:w-full max-sm:[zoom:1] max-sm:[&>article]:p-4"
          )}
          style={{ "--paper-zoom": scale } as CSSProperties}
        >
          <ResumePaper {...props} />
        </div>
      )}
    </div>
  );
}
