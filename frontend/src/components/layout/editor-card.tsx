import type { ComponentProps } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function EditorCard({ className, ...props }: ComponentProps<typeof Card>) {
  return (
    <Card
      {...props}
      data-slot="card"
      className={cn("min-h-0 min-w-0 gap-0 py-0 shadow-sm ring-0", className)}
    />
  );
}
