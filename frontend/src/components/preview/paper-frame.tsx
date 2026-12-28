import type { ComponentProps, ReactNode } from "react";
import { Expand } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import TiltedCard from "@/components/react-bits/TiltedCard";
import { SpotlightCard } from "@/components/shared/spotlight-card";
import { cn } from "@/lib/utils";

// Clip the scaled white page at the same edge that casts the shadow.
export function PaperFrame({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-paper-frame=""
      className={cn(
        "overflow-clip rounded-md shadow-sm print:overflow-visible print:rounded-none print:shadow-none",
        className
      )}
      {...props}
    />
  );
}

// Leave room for the shadow inside the scrollport. The A4 content stays at 210 mm.
export function PaperViewport({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      role="region"
      tabIndex={0}
      className={cn("min-h-0 flex-1 overflow-auto overscroll-contain px-2 pt-2 pb-4", className)}
      {...props}
    />
  );
}

const coverSizes = {
  template: "aspect-[3/2]",
  showcase: "aspect-square max-h-48 min-[821px]:aspect-[4/5] min-[821px]:max-h-[48svh]",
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
  const Cover = size === "draft" ? PaperFrame : "div";
  const face = (
    <>
      {size !== "draft" && <SpotlightCard />}
      <div
        aria-hidden
        inert
        data-template-cover={size === "draft" ? undefined : ""}
        className="absolute inset-0"
      >
        {size !== "draft" ? (
          <PaperFrame className="mx-[8%] mt-[8%]">{children}</PaperFrame>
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
    </>
  );
  return (
    <Cover data-nosnippet className={cn("group relative", coverSizes[size])}>
      {size === "draft" ? (
        face
      ) : (
        <TiltedCard
          className="absolute! inset-0"
          containerHeight="100%"
          imageHeight="100%"
          imageWidth="100%"
          rotateAmplitude={3}
          scaleOnHover={1.012}
          glare={0.12}
          shadow={0.16}
          gyroscope={false}
          radius={10}
          intro={false}
          showTooltip={false}
        >
          <div className="bg-muted relative isolate h-full">{face}</div>
        </TiltedCard>
      )}
    </Cover>
  );
}

export function PreviewButton({
  label,
  onPreview,
  className,
  ...props
}: ComponentProps<typeof Button> & {
  label: string;
  onPreview?: () => void;
}) {
  return (
    <Button
      variant="link"
      type="button"
      className={cn(
        "absolute inset-0 size-full cursor-zoom-in focus-visible:ring-inset",
        className
      )}
      aria-label={label}
      onClick={onPreview}
      {...props}
    />
  );
}
