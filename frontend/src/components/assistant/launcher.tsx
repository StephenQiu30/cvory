"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Portal } from "radix-ui";
import { AppWindow, GripHorizontal, MoveDiagonal2, PanelRight, RotateCcw, X } from "lucide-react";
import { MoreActions } from "@/components/shared/action-menu";
import { IconButton } from "@/components/shared/icon-button";
import { DropdownMenuGroup, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/typeset";
import { cn } from "@/lib/utils";
import { AssistantMark } from "./assistant-mark";
import { useAssistantWindow } from "./use-assistant-window";
import { useFloatingPosition } from "./use-floating-position";
import styles from "./assistant.module.css";

interface Props {
  dock?: string;
  children: (revealPage: () => void) => ReactNode;
}

// A shared portal keeps the assistant outside the page's scroll and stacking contexts.
export function AssistantLauncher(props: Props) {
  return (
    <Portal.Root asChild>
      <AssistantWindow {...props} />
    </Portal.Root>
  );
}

function AssistantWindow({ dock, children }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const { trigger, handlers, moved, reset } = useFloatingPosition(open, dock);
  const view = useAssistantWindow(open);
  const { bounds: b, mode, controls } = view;
  const floating = mode === "floating";
  const panel = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const fromKeyboard = useRef(false);

  useLayoutEffect(() => {
    if (open && fromKeyboard.current) panel.current?.focus({ preventScroll: true });
    if (!open && restoreFocus.current) {
      restoreFocus.current = false;
      trigger.current?.focus({ preventScroll: true });
    }
  }, [open, trigger]);
  function minimize() {
    restoreFocus.current = true;
    setOpen(false);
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
        compact
        circular
        label="打开简序 AI 助手"
        aria-expanded={open}
        aria-controls={started ? id : undefined}
        aria-describedby={id + "-hint"}
        title="简序 AI · 拖动可移动"
        hidden={open}
        className={cn(
          styles.ball,
          "invisible fixed top-0 left-0 z-40 size-12 cursor-grab touch-none active:cursor-grabbing min-[821px]:size-14 [&[hidden]]:hidden"
        )}
        {...handlers}
        onClick={(event) => {
          if (moved.current && event.detail) return;
          fromKeyboard.current = !event.detail;
          setStarted(true);
          setOpen(true);
        }}
      >
        <AssistantMark className="absolute inset-0 size-full" />
      </IconButton>
      <Text className="sr-only" as="span" id={id + "-hint"}>
        方向键移动，Home 复位，Esc 收起。
      </Text>
      {started && (
        <div
          id={id}
          ref={panel}
          role="region"
          aria-label="简序 AI 助手"
          tabIndex={-1}
          hidden={!open}
          data-mode={mode}
          className={cn(
            styles.frame,
            "bg-background text-foreground fixed z-40 flex min-h-0 flex-col overflow-hidden outline-none [&[hidden]]:hidden",
            floating && "rounded-2xl shadow-2xl",
            !floating && !b.split && b.left > 0 && "shadow-xl"
          )}
          style={{ left: b.left, top: b.top, width: b.width, height: b.height }}
        >
          <div
            data-slot="assistant-header"
            className="flex h-(--navbar-height) shrink-0 items-center gap-0.5 pr-2 pl-4"
          >
            <div
              className={cn(
                "flex h-full min-w-0 flex-1 items-center gap-2.5 select-none",
                floating &&
                  "focus-visible:ring-ring cursor-grab touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset active:cursor-grabbing"
              )}
              {...(floating
                ? {
                    ...controls("move"),
                    role: "group",
                    tabIndex: 0,
                    title: "拖动或用方向键移动",
                    "aria-label": "移动助手窗口",
                    "data-assistant-move": "",
                  }
                : {})}
            >
              <AssistantMark />
              <Text as="span" medium className="truncate">
                简序 AI
              </Text>
              {floating && (
                <GripHorizontal className="text-muted-foreground mx-auto size-4" aria-hidden />
              )}
            </div>
            <IconButton label={floating ? "停靠到右侧" : "切换为悬浮窗"} onClick={view.toggle}>
              {floating ? <PanelRight /> : <AppWindow />}
            </IconButton>
            <MoreActions label="助手布局" compact={false}>
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onSelect={() => {
                    reset();
                    view.reset();
                  }}
                >
                  <RotateCcw data-icon="inline-start" />
                  恢复默认布局
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </MoreActions>
            <IconButton label="收起助手" onClick={minimize}>
              <X />
            </IconButton>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-4">
            {children(() => {
              if (!b.wide) setOpen(false);
            })}
          </div>
          {b.maxWidth > b.minWidth && (
            <Separator
              className={styles.edge}
              orientation="vertical"
              decorative={false}
              aria-controls={id}
              aria-label="调整助手宽度"
              title="拖动或用左右键调宽"
              aria-valuemin={b.minWidth}
              aria-valuemax={b.maxWidth}
              aria-valuenow={Math.round(b.width)}
              tabIndex={0}
              {...controls("width")}
            />
          )}
          {floating && (
            <>
              {b.maxHeight > b.minHeight && (
                <Separator
                  className={styles.edge}
                  decorative={false}
                  aria-controls={id}
                  aria-label="调整助手高度"
                  title="拖动或用上下键调高"
                  aria-valuemin={b.minHeight}
                  aria-valuemax={b.maxHeight}
                  aria-valuenow={Math.round(b.height)}
                  tabIndex={0}
                  {...controls("height")}
                />
              )}
              <div
                aria-hidden="true"
                data-assistant-corner=""
                className="absolute bottom-0 left-0 grid size-6 cursor-sw-resize touch-none place-items-center"
                {...controls("corner")}
              >
                <MoveDiagonal2 className="text-muted-foreground size-3" />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
