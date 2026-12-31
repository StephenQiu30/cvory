"use client";

import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";

type Point = { x: number; y: number };
type Drag = { id: number; start: Point; origin: Point };
const key = "cvory:v1:assistant-position";
const clamp = (n: number, limit: number) => Math.max(0, Math.min(n, limit));

function savedPoint(): Point | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Number.isFinite(value?.x) && Number.isFinite(value?.y))
      return { x: clamp(value.x, 1), y: clamp(value.y, 1) };
  } catch {
    // The ball also works without persistent storage.
  }
  return null;
}

// The visible viewport can be much shorter than the layout viewport with a phone keyboard.
function bounds(size: number, dockId?: string) {
  const view = window.visualViewport;
  const width = view?.width ?? document.documentElement.clientWidth;
  const height = view?.height ?? window.innerHeight;
  const mobile = width <= 820;
  const top = Math.min(72, Math.max(12, (height - size) / 3));
  const left = (view?.offsetLeft ?? 0) + 12;
  const y = (view?.offsetTop ?? 0) + top;
  const w = Math.max(0, width - size - 24);
  const h = Math.max(0, height - size - top - (dockId ? 12 : 16));
  const dock = dockId ? document.getElementById(dockId) : null;
  const anchor = dock?.getBoundingClientRect();
  return {
    left,
    top: y,
    w,
    h,
    home: anchor?.width
      ? { x: anchor.x - left, y: anchor.y - y }
      : { x: w - 8, y: h - (mobile ? 64 : 16) },
    size,
  };
}

type Bounds = ReturnType<typeof bounds>;

export function useFloatingPosition(open: boolean, dockId?: string) {
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<Bounds | null>(null);
  const relative = useRef<Point | null>(null);
  const point = useRef<Point>({ x: 0, y: 0 });
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);

  function paint(next?: Point) {
    const b = box.current;
    if (!b || !trigger.current) return;
    const saved = relative.current;
    const x = clamp(next?.x ?? (saved ? saved.x * b.w : b.home.x), b.w);
    const y = clamp(next?.y ?? (saved ? saved.y * b.h : b.home.y), b.h);
    point.current = { x, y };
    trigger.current.style.transform = "translate3d(" + (b.left + x) + "px," + (b.top + y) + "px,0)";
    trigger.current.style.visibility = "visible";
  }

  useLayoutEffect(() => {
    relative.current = savedPoint();
  }, []);

  useLayoutEffect(() => {
    const dock = dockId ? document.getElementById(dockId) : null;
    if (dock) dock.hidden = open || !!relative.current;
    if (open) return;
    function resize() {
      if (!trigger.current) return;
      drag.current = null;
      box.current = bounds(trigger.current.offsetWidth, dockId);
      paint();
    }
    resize();
    // The editor adapts its height in the same viewport event. Measure the dock afterwards.
    let frame = 0;
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(resize);
    }
    const viewport = window.visualViewport;
    window.addEventListener("resize", schedule);
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
    };
  }, [open, dockId]);

  function remember(reset = false) {
    const b = box.current;
    if (!b) return;
    const { x, y } = point.current;
    relative.current = reset ? null : { x: x / (b.w || 1), y: y / (b.h || 1) };
    // A detached ball gives the full row back to the editor tabs.
    const dock = dockId ? document.getElementById(dockId) : null;
    if (dock) dock.hidden = open || !reset;
    if (reset && !open) {
      box.current = bounds(b.size, dockId);
      paint();
    }
    try {
      if (reset) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(relative.current));
    } catch {
      // Keep the current position in memory.
    }
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (current?.id !== event.pointerId) return;
    const dx = event.clientX - current.start.x,
      dy = event.clientY - current.start.y;
    if (!moved.current && Math.hypot(dx, dy) < 5) return;
    moved.current = true;
    paint({ x: current.origin.x + dx, y: current.origin.y + dy });
  }
  function cancel(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    paint();
  }
  return {
    trigger,
    moved,
    reset: () => remember(true),
    handlers: {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0) return;
        moved.current = false;
        drag.current = {
          id: event.pointerId,
          start: { x: event.clientX, y: event.clientY },
          origin: point.current,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: move,
      onPointerUp(event: PointerEvent<HTMLButtonElement>) {
        if (drag.current?.id !== event.pointerId) return;
        move(event);
        drag.current = null;
        if (moved.current) remember();
      },
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const step = event.shiftKey ? 48 : 12;
        const { x, y } = point.current;
        const directions: Record<string, Point> = {
          ArrowDown: { x, y: y + step },
          ArrowUp: { x, y: y - step },
          ArrowLeft: { x: x - step, y },
          ArrowRight: { x: x + step, y },
        };
        if (event.key !== "Home" && !directions[event.key]) return;
        event.preventDefault();
        if (event.key === "Home") return remember(true);
        paint(directions[event.key]);
        if (point.current.x !== x || point.current.y !== y) remember();
      },
    },
  };
}
