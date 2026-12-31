"use client";

// @assistant-ui/elements-chat-panel and elements-empty-state, Radix Nova.
import { Children, type ComponentProps, type ReactNode } from "react";
import { EmptyState } from "@/components/shared/feedback";
import { Message, MessageContent } from "@/components/ui/message";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { AssistantMark } from "@/components/assistant/assistant-mark";
import { Heading, Text, Typeset } from "@/components/ui/typeset";
import { cn } from "@/lib/utils";

export function ChatPanel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="chat-panel"
      className={cn("flex min-h-0 w-full min-w-0 flex-1 flex-col gap-3 text-sm", className)}
      {...props}
    />
  );
}

export function ChatPanelGreeting({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <EmptyState
      data-slot="empty-state"
      className="m-auto max-w-xs gap-5 px-0 py-4"
      media={<AssistantMark className="size-14 drop-shadow-md" />}
      title={
        <Heading as="h2" data-slot="empty-state-greeting" className="text-xl">
          {title}
        </Heading>
      }
      description={
        hint && (
          <Text size="sm" muted>
            {hint}
          </Text>
        )
      }
    >
      <div data-slot="empty-state-suggestions" className="grid w-full min-w-0 gap-1">
        {children}
      </div>
    </EmptyState>
  );
}

export function ChatPanelMessages({ children }: { children: ReactNode }) {
  return (
    <MessageScrollerProvider defaultScrollPosition="start" autoScroll={false}>
      <MessageScroller className="h-auto flex-1">
        <MessageScrollerViewport aria-label="助手对话">
          <MessageScrollerContent className="gap-3">
            {Children.map(
              children,
              (child) =>
                child !== null && (
                  <MessageScrollerItem className="has-[[data-slot=empty-state]]:my-auto">
                    {child}
                  </MessageScrollerItem>
                )
            )}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton aria-label="转到对话末尾" />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

export function ChatPanelUserMessage({ children }: { children: ReactNode }) {
  return (
    <Message align="end">
      <MessageContent>
        <Bubble align="end" variant="muted">
          <BubbleContent asChild>
            <Text preserve>{children}</Text>
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

export function ChatPanelAssistantMessage({ children, ...props }: ComponentProps<typeof Typeset>) {
  return (
    <Message>
      <MessageContent>
        <Bubble variant="ghost" className="max-w-full">
          <BubbleContent asChild>
            <Typeset compact {...props}>
              {typeof children === "string" ? <Text preserve>{children}</Text> : children}
            </Typeset>
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

export function ChatPanelTyping({ className, ...props }: Omit<ComponentProps<"span">, "children">) {
  return (
    <span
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
    </span>
  );
}
