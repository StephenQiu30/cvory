import type { ComponentProps, ReactNode, Ref } from "react";
import { Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  ref,
}: {
  label: string;
  title?: string;
  children: ReactNode;
  disabled?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          ref={ref}
          variant="ghost"
          size="icon"
          aria-label={label}
          title={title}
          disabled={disabled}
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <ActionMenuContent>{children}</ActionMenuContent>
    </DropdownMenu>
  );
}
