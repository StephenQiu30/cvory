"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Adapted from React Bits SpotlightCard-TS-TW (David Haz, public/licenses/react-bits.txt).
// Keep motion on a decorative layer, separate from controls and editable content.
function trackPointer(light: HTMLSpanElement, host: HTMLElement) {
  const motion = window.matchMedia(
    "screen and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
  );
  let frame = 0;
  let last = 0;
  let pointer: PointerEvent | undefined;
  let x = 0;
  let y = 0;
  let targetX = 0;
  let targetY = 0;

  function tick(now: number) {
    frame = 0;
    if (pointer) {
      const rect = light.getBoundingClientRect();
      targetX = pointer.clientX - rect.left;
      targetY = pointer.clientY - rect.top;
      pointer = undefined;
    }
    // The highlight settles at the same speed on 60 and 120 Hz displays.
    const follow = last ? 1 - Math.exp(-Math.max(1, now - last) / 55) : 1;
    x += (targetX - x) * follow;
    y += (targetY - y) * follow;
    light.style.setProperty("--spot-x", `${x.toFixed(1)}px`);
    light.style.setProperty("--spot-y", `${y.toFixed(1)}px`);
    if (!last) {
      light.dataset.active = "";
      window.addEventListener("scroll", stop, true);
      window.addEventListener("blur", stop);
    }
    last = now;
    if (Math.hypot(targetX - x, targetY - y) > 0.25) {
      frame = requestAnimationFrame(tick);
    }
  }

  function move(event: PointerEvent) {
    if (!motion.matches || event.pointerType === "touch") return;
    pointer = event;
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    pointer = undefined;
    frame = last = 0;
    delete light.dataset.active;
    window.removeEventListener("scroll", stop, true);
    window.removeEventListener("blur", stop);
  }

  host.addEventListener("pointermove", move);
  host.addEventListener("pointerleave", stop);
  host.addEventListener("pointercancel", stop);
  motion.addEventListener("change", stop);
  return () => {
    stop();
    host.removeEventListener("pointermove", move);
    host.removeEventListener("pointerleave", stop);
    host.removeEventListener("pointercancel", stop);
    motion.removeEventListener("change", stop);
  };
}

export function SpotlightCard({ children }: { children?: ReactNode }) {
  const layer = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const light = layer.current;
    if (light?.parentElement) return trackPointer(light, light.parentElement);
  }, []);

  return (
    <span
      aria-hidden="true"
      ref={layer}
      data-spotlight=""
      className="pointer-events-none absolute inset-0 -z-10 overflow-clip rounded-[inherit] print:hidden"
    >
      {children}
    </span>
  );
}
