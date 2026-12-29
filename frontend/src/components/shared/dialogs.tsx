"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ButtonSpinner, PendingButton } from "./pending-button";
import { cn } from "@/lib/utils";

const panelSizes = {
  compact: "sm:max-w-sm",
  default: "sm:max-w-md",
  large: "sm:max-w-lg",
  wide: "sm:max-w-3xl",
  review:
    "flex flex-col overflow-hidden sm:max-w-[min(94vw,64rem)] max-sm:max-h-[96dvh] max-sm:max-w-[calc(100%-1rem)]",
  paper: "flex flex-col overflow-hidden sm:max-w-[min(94vw,54rem)]",
};

export function DialogPanel({
  size = "default",
  className,
  ...props
}: ComponentProps<typeof DialogContent> & { size?: keyof typeof panelSizes }) {
  return (
    <DialogContent
      className={cn(
        "max-h-[90dvh] overflow-y-auto overscroll-contain",
        panelSizes[size],
        className
      )}
      {...props}
    />
  );
}

interface DialogProps {
  title: string;
  description?: ReactNode;
  busy?: boolean;
  onDismiss: () => void;
  onCloseAutoFocus?: (event: Event) => void;
}

export function ConfirmDialog({
  title,
  description,
  busy,
  destructive,
  confirmLabel,
  onConfirm,
  onDismiss,
  onCloseAutoFocus,
}: DialogProps & {
  description: ReactNode;
  destructive?: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onDismiss();
      }}
    >
      <AlertDialogContent
        className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="min-w-0 wrap-anywhere">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="mobile-control" disabled={busy}>
            取消
          </AlertDialogCancel>
          <AlertDialogAction
            className="mobile-control"
            aria-busy={busy}
            disabled={busy}
            variant={destructive ? "destructive" : "default"}
            onClick={(event) => {
              // The caller closes after success, or leaves the dialog open for a retry.
              event.preventDefault();
              onConfirm();
            }}
          >
            {busy && <ButtonSpinner />}
            {confirmLabel ?? "确认"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function FormDialog({
  title,
  description,
  busy,
  disabled,
  submitLabel,
  onSubmit,
  onDismiss,
  onCloseAutoFocus,
  children,
}: DialogProps & {
  children: ReactNode;
  submitLabel: ReactNode;
  disabled?: boolean;
  onSubmit: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onDismiss();
      }}
    >
      <DialogPanel
        onCloseAutoFocus={onCloseAutoFocus}
        showCloseButton={!busy}
        {...(!description && { "aria-describedby": undefined })}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && !disabled) onSubmit();
          }}
        >
          {children}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" className="mobile-control" type="button" disabled={busy}>
                取消
              </Button>
            </DialogClose>
            <PendingButton type="submit" className="mobile-control" disabled={disabled} busy={busy}>
              {submitLabel}
            </PendingButton>
          </DialogFooter>
        </form>
      </DialogPanel>
    </Dialog>
  );
}
