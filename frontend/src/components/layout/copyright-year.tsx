"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// The static build and the visitor can be in different calendar years.
export function CopyrightYear() {
  return useSyncExternalStore(
    subscribe,
    () => String(new Date().getFullYear()),
    () => ""
  );
}
