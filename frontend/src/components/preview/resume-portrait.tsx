"use client";

import { useState } from "react";
import { ImageOff, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortraitLayout } from "@/lib/templates/presets";

interface PortraitProps {
  src?: string;
  layout: PortraitLayout;
  variant?: "paper" | "field" | "list";
  readingSide?: "left" | "right";
}

export function ResumePortrait({ src, layout, variant = "paper", readingSide }: PortraitProps) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const circle = layout.shape === "circle";
  const widths = { paper: layout.width, field: 60, list: circle ? 32 : 30 };
  const width = readingSide ? 44 : widths[variant];
  const height = (width * layout.height) / layout.width;
  const shape = cn(
    "shrink-0",
    circle ? "rounded-full" : variant === "field" ? "rounded-lg" : "rounded"
  );
  if (!src || src === failedSrc) {
    if (variant !== "field") return null;
    const Icon = src ? ImageOff : UserRound;
    return (
      <span
        role={src ? "img" : undefined}
        aria-label={src ? "头像载入失败，可重新选择" : undefined}
        aria-hidden={!src || undefined}
        title={src ? "头像载入失败，可重新选择" : undefined}
        className={cn(shape, "bg-muted text-muted-foreground grid place-items-center")}
        style={{ width, height }}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      data-resume-portrait={variant === "paper" ? "" : undefined}
      alt={variant === "list" ? "" : variant === "field" ? "头像预览" : "个人头像"}
      width={width}
      height={height}
      style={{ width, height }}
      className={cn(
        shape,
        "object-cover object-center",
        variant === "field" && "bg-muted",
        readingSide && "row-start-1",
        readingSide === "left" && "col-start-1",
        readingSide === "right" && "col-start-2"
      )}
      onError={() => setFailedSrc(src)}
    />
  );
}
