import { Heading } from "@/components/ui/typeset";
import { motion } from "@/components/motion/presets";
import FadeContent from "@/components/react-bits/FadeContent";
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
    <FadeContent
      {...motion.switch}
      data-page-heading=""
      className="flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2">
        <Heading
          as="h1"
          id={id}
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          {title}
        </Heading>
        {count && <CountBadge count={count} />}
      </div>
      {children}
    </FadeContent>
  );
}

export function IntroHeading({ className, ...props }: ComponentProps<"h1">) {
  return (
    <Heading
      as="h1"
      className={cn(
        "text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl",
        className
      )}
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
  return <Heading as="h2" className={cn(sectionSizes[size], className)} {...props} />;
}
