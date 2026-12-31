"use client";

import type { ComponentProps } from "react";
// assistant-ui elements-chat-panel, adapted to the existing floating panel and Typeset.
import { Heading, Text, Typeset } from "@/components/ui/typeset";
import { cn } from "@/lib/utils";

export function ChatPanel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="chat-panel"
      className={cn("flex min-h-0 w-full min-w-0 flex-col gap-3 text-sm", className)}
      {...props}
    />
  );
}

// The assistant-ui empty-state greeting shares the panel's spacing and typography.
export function ChatPanelGreeting({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div data-slot="empty-state" className="grid gap-1.5">
      <Heading as="h2" data-slot="empty-state-greeting" className="text-base font-medium">
        {title}
      </Heading>
      <Text muted size="sm" className="leading-relaxed">
        {children}
      </Text>
    </div>
  );
}

export function ChatPanelMessages({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="chat-panel-messages"
      className={cn(
        "flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain [&>*]:shrink-0",
        className
      )}
      {...props}
    />
  );
}

export function ChatPanelUserMessage({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="chat-panel-user-message"
      className={cn(
        "bg-muted",
        "fade-in slide-in-from-bottom-1 animate-in max-w-[90%] self-end rounded-2xl px-3 py-1.5 text-sm wrap-anywhere whitespace-pre-wrap duration-300 motion-reduce:animate-none",
        className
      )}
      {...props}
    />
  );
}

export function ChatPanelAssistantMessage({ className, ...props }: ComponentProps<typeof Typeset>) {
  return (
    <Typeset
      compact
      data-slot="chat-panel-assistant-message"
      className={cn("max-w-full self-start wrap-anywhere whitespace-pre-wrap", className)}
      {...props}
    />
  );
}

export function ChatPanelTyping({ className, ...props }: Omit<ComponentProps<"div">, "children">) {
  return (
    <div
      data-slot="chat-panel-typing"
      className={cn(
        "fade-in animate-in flex gap-1 self-start px-1 duration-300 motion-reduce:animate-none",
        className
      )}
      {...props}
    >
      {["-0.32s", "-0.16s", "0s"].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className="bg-foreground/40 size-1 animate-bounce rounded-full motion-reduce:animate-none"
          style={{ animationDelay: delay, animationDuration: "1.1s" }}
        />
      ))}
    </div>
  );
}
