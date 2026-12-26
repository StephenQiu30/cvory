"use client";

import { useSyncExternalStore } from "react";

const queries = ["(min-width:821px)", "(min-width:1081px)"];
function subscribe(notify: () => void) {
  const media = queries.map((s) => window.matchMedia(s));
  media.forEach((q) => q.addEventListener("change", notify));
  return () => media.forEach((q) => q.removeEventListener("change", notify));
}
function screenLayout() {
  return window.matchMedia(queries[1]).matches
    ? "wide"
    : window.matchMedia(queries[0]).matches
      ? "compact"
      : "mobile";
}
export function useScreenLayout() {
  return useSyncExternalStore(subscribe, screenLayout, () => "mobile" as const);
}
