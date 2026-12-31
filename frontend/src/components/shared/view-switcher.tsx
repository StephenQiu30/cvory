"use client";

import type { ComponentProps } from "react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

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
        "min-h-11 gap-1 px-2 group-data-horizontal/tabs:after:bottom-0 max-[359px]:px-1 max-[359px]:text-xs sm:px-3",
        className
      )}
      {...props}
    />
  );
}
