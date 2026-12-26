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
  template: "aspect-[3/2]",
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
    <div
      data-nosnippet
      className={cn(
        "group relative overflow-hidden rounded-lg",
        size === "template" ? "bg-muted" : "ring-foreground/10 shadow-sm ring-1",
        coverSizes[size]
      )}
    >
      <div aria-hidden inert className="absolute inset-0">
        {size === "template" ? (
          <PaperFrame className="mx-[8%] mt-[8%] motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-focus-within:-translate-y-1 motion-safe:pointer-fine:group-hover:-translate-y-1">
            {children}
          </PaperFrame>
        ) : (
          children
        )}
      </div>
      {badge && (
        <Badge variant="secondary" className="absolute bottom-2 left-2">
          {badge}
        </Badge>
      )}
      <Link
        {...link}
        aria-label={label}
        className="focus-visible:ring-ring absolute inset-0 rounded-[inherit] focus-visible:ring-2 focus-visible:ring-inset"
      >
        {size !== "draft" && (
          <span className="bg-background absolute right-2 bottom-2 flex size-8 items-center justify-center rounded-lg opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
            <Expand className="size-4" aria-hidden />
          </span>
        )}
      </Link>
    </div>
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
