import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

// The button announces its busy state. The spinner must not change its accessible name.
export function ButtonSpinner() {
  return <Spinner aria-hidden data-icon="inline-start" />;
}

export function PendingButton({
  busy,
  disabled,
  icon,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "asChild" | "aria-busy"> & {
  busy?: boolean;
  icon?: ReactNode;
}) {
  return (
    <Button {...props} aria-busy={busy} disabled={busy || disabled}>
      {busy ? <ButtonSpinner /> : icon}
      {children}
    </Button>
  );
}
