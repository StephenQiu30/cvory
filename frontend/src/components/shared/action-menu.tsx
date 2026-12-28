import { IconButton } from "@/components/shared/icon-button";
import type { ComponentProps, ReactNode, Ref } from "react";
import { Ellipsis } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export function ActionMenuContent({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      align="end"
      className={cn(
        "w-48 max-w-[calc(100vw-2rem)] [&_[role^=menuitem]]:min-h-8 [&_[role^=menuitem]]:gap-2 max-[821px]:[&_[role^=menuitem]]:min-h-11",
        className
      )}
      {...props}
    />
  );
}

export function MoreActions({
  label,
  title = label,
  children,
  disabled,
  compact = true,
  ref,
}: {
  label: string;
  title?: string;
  children: ReactNode;
  disabled?: boolean;
  compact?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton compact={compact} ref={ref} label={label} title={title} disabled={disabled}>
          <Ellipsis />
        </IconButton>
      </DropdownMenuTrigger>
      <ActionMenuContent>{children}</ActionMenuContent>
    </DropdownMenu>
  );
}
