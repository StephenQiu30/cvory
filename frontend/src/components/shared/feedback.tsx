import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { CircleAlert, Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function StatusAlert({ title, description }: { title: ReactNode; description: ReactNode }) {
  return (
    <Alert>
      <Info aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  );
}

export function ErrorAlert({ title, description }: { title: ReactNode; description: ReactNode }) {
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  onRetry,
  children,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  onRetry?: () => void;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Empty>
      <EmptyHeader>
        {Icon && (
          <EmptyMedia variant="icon">
            <Icon aria-hidden />
          </EmptyMedia>
        )}
        <EmptyTitle role="status">{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {(children || onRetry) && (
        <EmptyContent className="flex-row flex-wrap justify-center">
          {children}
          {onRetry && (
            <Button type="button" size="sm" onClick={onRetry}>
              重试
            </Button>
          )}
        </EmptyContent>
      )}
    </Empty>
  );
}

export function LoadingState({ label, className }: { label: string; className?: string }) {
  return <Skeleton role="status" aria-label={label} className={cn("h-32 w-full", className)} />;
}

export function FileDropArea({
  dragging,
  hintId,
  children,
  hint,
}: {
  dragging: boolean;
  hintId: string;
  children: ReactNode;
  hint: ReactNode;
}) {
  return (
    <Empty className={cn("border", dragging && "bg-muted border-ring")}>
      {children}
      <EmptyDescription id={hintId}>{hint}</EmptyDescription>
    </Empty>
  );
}
