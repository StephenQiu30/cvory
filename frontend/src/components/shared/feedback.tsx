import type { ReactNode } from "react";
import { CircleAlert, X, type LucideIcon } from "lucide-react";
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

export function StatusAlert({
  children,
  actions,
  onDismiss,
}: {
  children: ReactNode;
  actions?: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <Alert role="status">
      <AlertDescription className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 wrap-anywhere">{children}</span>
        {actions}
        {onDismiss && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title="关闭提示"
            aria-label="关闭提示"
            onClick={onDismiss}
          >
            <X />
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

export function ErrorAlert({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden />
      <AlertTitle className="min-w-0 wrap-anywhere">{children}</AlertTitle>
      {onRetry && (
        <AlertDescription>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="max-[821px]:min-h-11"
            onClick={onRetry}
          >
            重试
          </Button>
        </AlertDescription>
      )}
    </Alert>
  );
}

export function LoadingState({ label, className }: { label: string; className?: string }) {
  return <Skeleton role="status" aria-label={label} className={cn("h-32 w-full", className)} />;
}
