"use client";

import { useState } from "react";
import { ImageOff, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortraitLayout } from "@/lib/templates/presets";

interface PortraitProps {
  src?: string;
  placeholder?: boolean;
  layout: PortraitLayout;
  variant?: "paper" | "field" | "list";
}

export function ResumePortrait({
  src,
  layout,
  variant = "paper",
  placeholder = false,
}: PortraitProps) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const circle = layout.shape === "circle";
  const widths = { paper: layout.width, field: 60, list: circle ? 32 : 30 };
  const width = widths[variant];
  const height = (width * layout.height) / layout.width;
  const shape = cn("shrink-0", circle ? "rounded-full" : "rounded");
  if (!src || src === failedSrc) {
    if (variant !== "field" && !placeholder) return null;
    const Icon = src ? ImageOff : UserRound;
    return (
      <span
        data-paper-placeholder={placeholder || undefined}
        data-resume-portrait={placeholder ? "" : undefined}
        data-field={placeholder ? "avatar_url" : undefined}
        role={src ? "img" : undefined}
        aria-label={src ? "头像载入失败，可重新选择" : undefined}
        aria-hidden={!src || undefined}
        title={src ? "头像载入失败，可重新选择" : placeholder ? "上传头像" : undefined}
        className={cn(shape, "bg-muted text-muted-foreground grid place-items-center border")}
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
      className={cn(shape, "object-cover object-center")}
      onError={() => setFailedSrc(src)}
    />
  );
}
