"use client";

import type { ComponentProps } from "react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

const segment =
  "text-muted-foreground hover:text-foreground rounded-lg transition-colors motion-reduce:transition-none";

export function ViewTabs({ className, ...props }: ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      variant="line"
      className={cn("min-h-11 w-full shrink-0 justify-start gap-1 border-b p-0", className)}
      {...props}
    />
  );
}

export function ViewTab({ className, ...props }: ComponentProps<typeof TabsTrigger>) {
  return (
    <TabsTrigger
      className={cn(
        "hover:bg-muted/60 min-h-11 gap-1 px-2 transition-colors group-data-horizontal/tabs:after:bottom-0 data-active:font-semibold motion-reduce:transition-none max-[359px]:px-1 max-[359px]:text-xs sm:px-3",
        className
      )}
      {...props}
    />
  );
}

export function ViewGroup({ className, ...props }: ComponentProps<typeof ToggleGroup>) {
  return (
    <ToggleGroup
      spacing={1}
      className={cn("bg-muted shrink-0 rounded-xl p-1", className)}
      {...props}
    />
  );
}

export function ViewOption({ className, ...props }: ComponentProps<typeof ToggleGroupItem>) {
  return (
    <ToggleGroupItem
      className={cn(
        segment,
        "mobile-control data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs",
        className
      )}
      {...props}
    />
  );
}

export function WorkspaceTab({ className, ...props }: ComponentProps<typeof TabsTrigger>) {
  return (
    <TabsTrigger
      className={cn(
        segment,
        "data-active:bg-primary! data-active:text-primary-foreground! min-h-11 gap-1.5 rounded-xl px-1 text-[13px] max-[359px]:flex-col max-[359px]:gap-0.5 max-[359px]:text-xs",
        className
      )}
      {...props}
    />
  );
}
