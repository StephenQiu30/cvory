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

export function IntroHeading(props: ComponentProps<"h1">) {
  return (
    <h1
      className="text-3xl font-semibold tracking-tight text-balance min-[355px]:text-4xl sm:leading-tight lg:text-5xl xl:text-[3.375rem]"
      {...props}
    />
  );
}

const sectionSizes = {
  display: "text-xl font-semibold tracking-tight sm:text-2xl",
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
