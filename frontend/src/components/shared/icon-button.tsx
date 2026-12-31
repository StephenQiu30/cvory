import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type IconButtonProps = Omit<ComponentProps<typeof Button>, "size" | "aria-label"> & {
  label: string;
  compact?: boolean;
  circular?: boolean;
  size?: "icon-xs" | "icon" | "icon-sm" | "icon-lg";
};

export function IconButton({
  label,
  title = label,
  size = "icon",
  compact = false,
  circular = false,
  className,
  ...props
}: IconButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size={size}
      aria-label={label}
      title={title}
      className={cn(!compact && "mobile-icon", circular && "rounded-full", className)}
      {...props}
    />
  );
}
