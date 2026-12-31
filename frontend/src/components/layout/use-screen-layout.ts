"use client";

import { useSyncExternalStore } from "react";

const inset = "--assistant-inset";
const change = "cvory:layout-change";

export function reserveAssistantSpace(width: number) {
  const root = document.documentElement;
  if (width > 0) root.style.setProperty(inset, width + "px");
  else root.style.removeProperty(inset);
  window.dispatchEvent(new Event(change));
}

function subscribe(notify: () => void) {
  window.addEventListener("resize", notify);
  window.addEventListener(change, notify);
  return () => {
    window.removeEventListener("resize", notify);
    window.removeEventListener(change, notify);
  };
}

function screenLayout() {
  // Only the physical viewport switches the editor to mobile tabs. On resize the
  // previous inset may still be present until the assistant measures its new bounds.
  if (window.innerWidth <= 820) return "mobile";
  const reserved = parseFloat(document.documentElement.style.getPropertyValue(inset)) || 0;
  return window.innerWidth - reserved >= 1081 ? "wide" : "compact";
}

export function useScreenLayout() {
  return useSyncExternalStore(subscribe, screenLayout, () => "mobile" as const);
}
