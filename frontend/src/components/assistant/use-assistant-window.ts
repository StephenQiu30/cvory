"use client";

import { useLayoutEffect, useState, useRef, type KeyboardEvent, type PointerEvent } from "react";
import {
  adjustLayout,
  defaultLayout,
  panelBounds,
  readLayout,
  type Handle,
  type Layout,
  type Viewport,
} from "@/lib/storage/assistant-layout";
import { reserveAssistantSpace } from "@/components/layout/use-screen-layout";

const key = "cvory:v1:assistant-layout";
function viewport(): Viewport {
  const view = window.visualViewport;
  return {
    width: Math.min(view?.width ?? window.innerWidth, document.documentElement.clientWidth),
    height: view?.height ?? window.innerHeight,
    left: view?.offsetLeft ?? 0,
    top: view?.offsetTop ?? 0,
  };
}

function storedLayout() {
  try {
    return readLayout(localStorage.getItem(key));
  } catch {
    return defaultLayout;
  }
}

type Drag = { id: number; handle: Handle; start: Layout; x: number; y: number };

/** The panel is mounted inside a client-only portal. Never persist the prompt or open state. */
export function useAssistantWindow(open: boolean) {
  const [view, setView] = useState(viewport);
  const [layout, setLayout] = useState(storedLayout);
  const drag = useRef<Drag | null>(null);
  const bounds = panelBounds(view, layout);
  const inset = open && bounds.split ? bounds.width : 0;
  useLayoutEffect(() => {
    reserveAssistantSpace(inset);
  }, [inset]);
  useLayoutEffect(() => () => reserveAssistantSpace(0), []);

  useLayoutEffect(() => {
    if (!open) return;
    const visual = window.visualViewport;
    function measure() {
      const next = viewport();
      setView(next);
    }
    measure();
    window.addEventListener("resize", measure);
    visual?.addEventListener("resize", measure);
    visual?.addEventListener("scroll", measure);
    return () => {
      drag.current = null;
      window.removeEventListener("resize", measure);
      visual?.removeEventListener("resize", measure);
      visual?.removeEventListener("scroll", measure);
    };
  }, [open]);

  function save(next: Layout) {
    setLayout(next);
    try {
      if (next === defaultLayout) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Retain preferences for this page when storage is disabled. */
    }
  }
  function pointer(event: PointerEvent<HTMLElement>, finished = false) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const next = adjustLayout(d.start, view, d.handle, event.clientX - d.x, event.clientY - d.y);
    if (finished) {
      drag.current = null;
      save(next);
    } else setLayout(next);
  }
  function cancel(event: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    setLayout(d.start);
  }
  function controls(handle: Handle) {
    return {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (!event.isPrimary || event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          id: event.pointerId,
          handle,
          start: layout,
          x: event.clientX,
          y: event.clientY,
        };
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => pointer(event),
      onPointerUp: (event: PointerEvent<HTMLElement>) => pointer(event, true),
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onKeyDown(event: KeyboardEvent<HTMLElement>) {
        if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing) return;
        const step = event.shiftKey ? 48 : 12;
        const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
        const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
        if ((!dx && !dy) || (handle === "height" && !dy) || (handle === "width" && !dx)) return;
        event.preventDefault();
        save(adjustLayout(layout, view, handle, dx, dy));
      },
    };
  }
  return {
    bounds,
    mode: layout.mode,
    controls,
    reset: () => save(defaultLayout),
    toggle: () => save({ ...layout, mode: layout.mode === "floating" ? "docked" : "floating" }),
  };
}
