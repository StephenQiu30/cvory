import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function CountBadge({ count }: { count: string }) {
  return (
    <Badge variant="secondary" role="status">
      {count}
    </Badge>
  );
}

export function PageHeader({
  id,
  title,
  count,
  children,
}: {
  id?: string;
  title: string;
  count?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <h1 id={id} tabIndex={-1} className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        {count && <CountBadge count={count} />}
      </div>
      {children}
    </div>
  );
}

const sectionSizes = {
  display: "text-3xl tracking-tight min-[821px]:text-[clamp(2.5rem,3.6vw,3.5rem)]",
  default: "text-lg font-semibold",
  compact: "text-sm font-semibold",
};

export function SectionHeading({
  size = "default",
  className,
  ...props
}: ComponentProps<"h2"> & { size?: keyof typeof sectionSizes }) {
  return <h2 className={cn(sectionSizes[size], className)} {...props} />;
}
