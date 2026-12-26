import type { ComponentProps, ReactNode } from "react";
import { Expand } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Screen chrome stays outside ResumePaper and the print routes.
export function PaperFrame({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("ring-foreground/10 shadow-sm ring-1", className)} {...props} />;
}

const coverSizes = {
  page: "aspect-[210/297]",
  template: "aspect-[4/3]",
  draft: "aspect-[16/10]",
};

export function PaperCover({
  size,
  label,
  badge,
  children,
  ...link
}: Pick<ComponentProps<typeof Link>, "href" | "onNavigate" | "tabIndex"> & {
  size: keyof typeof coverSizes;
  label: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <PaperFrame
      data-nosnippet
      className={cn(
        "relative overflow-hidden rounded-md hover:shadow-lg motion-safe:transition-shadow",
        coverSizes[size]
      )}
    >
      <div aria-hidden inert className="absolute inset-0">
        {children}
      </div>
      {badge && (
        <Badge variant="secondary" className="absolute bottom-2 left-2">
          {badge}
        </Badge>
      )}
      <Link
        {...link}
        aria-label={label}
        className="group focus-visible:ring-ring absolute inset-0 rounded-[inherit] focus-visible:ring-2 focus-visible:ring-inset"
      >
        {size !== "draft" && (
          <span className="bg-background absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-lg shadow-sm transition-opacity min-[821px]:opacity-0 min-[821px]:group-hover:opacity-100 min-[821px]:group-focus-visible:opacity-100">
            <Expand className="size-4" aria-hidden />
          </span>
        )}
      </Link>
    </PaperFrame>
  );
}

export function PreviewButton({
  label,
  onPreview,
  tabIndex,
}: {
  label: string;
  onPreview: () => void;
  tabIndex?: number;
}) {
  return (
    <Button
      variant="link"
      type="button"
      tabIndex={tabIndex}
      className="absolute inset-0 size-full cursor-zoom-in"
      aria-label={label}
      onClick={onPreview}
    />
  );
}
