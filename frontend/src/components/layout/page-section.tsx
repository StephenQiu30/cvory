import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function PageSection({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("flex min-w-0 flex-col gap-6", className)} {...props} />;
}
