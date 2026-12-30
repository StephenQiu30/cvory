"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Crosshair, Minus, Sparkles } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IconButton } from "@/components/shared/icon-button";
import { useFloatingPosition } from "./use-floating-position";

interface Props {
  dock?: string;
  children: (minimize: () => void) => ReactNode;
}

export function AssistantLauncher({ dock, children }: Props) {
  const id = useId();
  const { trigger, panel, handlers, moved, reset } = useFloatingPosition(dock);
  const heading = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const fromKeyboard = useRef(false);
  useLayoutEffect(() => {
    // Finish keyboard focus before the next key can reach a control inside the panel.
    if (open && fromKeyboard.current) heading.current?.focus({ preventScroll: true });
  }, [open]);
  function minimize() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return (
    <div
      data-assistant=""
      data-nosnippet=""
      className="print:hidden"
      onKeyDown={(event) => {
        if (
          open &&
          event.key === "Escape" &&
          !event.nativeEvent.isComposing &&
          !event.defaultPrevented &&
          event.currentTarget.contains(event.target as Node)
        ) {
          event.preventDefault();
          event.stopPropagation();
          minimize();
        }
      }}
    >
      <IconButton
        ref={trigger}
        variant="default"
        compact
        label={open ? "收起简序 AI 助手" : "打开简序 AI 助手"}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-describedby={id + "-hint"}
        title="简序 AI 助手 · 拖动或用方向键移动"
        className="invisible fixed top-0 left-0 z-40 size-12 touch-none rounded-full shadow-lg active:cursor-grabbing"
        {...handlers}
        onClick={(event) => {
          if (moved.current && event.detail) return;
          if (open) return minimize();
          fromKeyboard.current = !event.detail;
          setStarted(true);
          setOpen(true);
        }}
      >
        <Sparkles aria-hidden className="size-5" />
      </IconButton>
      <span id={id + "-hint"} className="sr-only">
        拖动或按方向键移动，Home 键复位，Esc 收起。
      </span>
      <div ref={panel} className="pointer-events-none fixed top-0 left-0 z-40 flex flex-col">
        {started && (
          <Card
            id={id}
            role="region"
            aria-label="简序 AI 助手"
            hidden={!open}
            className="pointer-events-auto max-h-[min(100%,37rem)] min-h-0 gap-3 shadow-xl [&[hidden]]:hidden"
          >
            <CardHeader className="flex shrink-0 items-center gap-2">
              <Sparkles aria-hidden className="size-4" />
              <CardTitle ref={heading} tabIndex={-1} className="mr-auto outline-none">
                简序助手
              </CardTitle>
              <IconButton label="复位悬浮球" onClick={reset}>
                <Crosshair />
              </IconButton>
              <IconButton label="收起助手" onClick={minimize}>
                <Minus />
              </IconButton>
            </CardHeader>
            <CardContent className="flex min-h-0 flex-col overflow-y-auto overscroll-contain">
              {children(() => setOpen(false))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
