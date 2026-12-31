import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Typeset({
  as: Tag = "div",
  compact,
  className,
  ...props
}: ComponentProps<"div"> & { as?: "div" | "section"; compact?: boolean }) {
  return (
    <Tag
      className={cn(
        "typeset",
        compact && "[--typeset-flow:0.5em] [--typeset-leading:1.6]",
        className
      )}
      {...props}
    />
  );
}

const sizes = { xs: "text-xs", sm: "text-sm", base: "text-base" };

export function Text({
  as: Tag = "p",
  muted,
  size,
  medium,
  preserve,
  className,
  ...props
}: ComponentProps<"p"> & {
  as?: "p" | "span" | "strong" | "dt" | "dd";
  muted?: boolean;
  size?: keyof typeof sizes;
  medium?: boolean;
  preserve?: boolean;
}) {
  return (
    <Tag
      className={cn(
        size && sizes[size],
        muted && "text-muted-foreground",
        medium && "font-medium",
        preserve && "wrap-anywhere whitespace-pre-wrap",
        className
      )}
      {...props}
    />
  );
}

export function Heading({ as: Tag, ...props }: ComponentProps<"h1"> & { as: "h1" | "h2" | "h3" }) {
  return <Tag {...props} />;
}
