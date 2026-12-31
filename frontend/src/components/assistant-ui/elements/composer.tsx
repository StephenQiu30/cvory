"use client";

// assistant-ui elements-composer. Use the shared shadcn input group for multiline commands.
import type { ComponentProps } from "react";
import { ArrowUpIcon } from "lucide-react";
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "@/components/ui/input-group";
import { IconButton } from "@/components/shared/icon-button";
import { cn } from "@/lib/utils";

export function Composer({ className, ...props }: ComponentProps<typeof InputGroup>) {
  return (
    <InputGroup
      data-slot="composer"
      aria-label="助手指令"
      className={cn("bg-muted/70 shrink-0 rounded-2xl border-0", className)}
      {...props}
    />
  );
}

export function ComposerToolbar(props: ComponentProps<typeof InputGroupAddon>) {
  return <InputGroupAddon align="block-end" data-slot="composer-toolbar" {...props} />;
}

export function ComposerInput({
  onSubmit,
  onKeyDown,
  className,
  ...props
}: Omit<ComponentProps<typeof InputGroupTextarea>, "onSubmit"> & { onSubmit?: () => void }) {
  return (
    <InputGroupTextarea
      rows={1}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented) return;
        if (
          event.key !== "Enter" ||
          event.shiftKey ||
          event.nativeEvent.isComposing ||
          event.nativeEvent.keyCode === 229
        )
          return;
        // A command can move focus into a dialog before the browser dispatches the Enter click.
        event.preventDefault();
        onSubmit?.();
      }}
      className={cn("max-h-24 min-h-11", className)}
      {...props}
    />
  );
}

export function ComposerSend({
  idle,
  label,
  onClick,
  ...props
}: Omit<ComponentProps<typeof IconButton>, "children"> & { idle: boolean }) {
  return (
    <IconButton
      label={label}
      circular
      data-slot="composer-send"
      size="icon"
      variant={idle ? "secondary" : "default"}
      className="ml-auto"
      aria-disabled={idle}
      onClick={idle ? undefined : onClick}
      {...props}
    >
      <ArrowUpIcon />
    </IconButton>
  );
}
