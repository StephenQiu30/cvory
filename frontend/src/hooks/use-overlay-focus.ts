"use client";

import { useRef, type FocusEvent } from "react";

/** Restore focus for controlled overlays that can open from several different buttons. */
export function useOverlayFocus() {
  const trigger = useRef<HTMLElement | null>(null);

  function rememberTrigger(event: FocusEvent<HTMLElement>) {
    const target = event.target;
    if (target instanceof HTMLButtonElement && event.currentTarget.contains(target)) {
      trigger.current = target;
    }
  }

  function restoreFocus(event: Event) {
    const destination = trigger.current?.isConnected
      ? trigger.current
      : document.getElementById("main-content");
    if (destination) {
      event.preventDefault();
      destination.focus({ preventScroll: true });
    }
  }

  return { rememberTrigger, restoreFocus };
}
