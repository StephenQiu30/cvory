"use client";

import { useScreenLayout } from "@/components/layout/use-screen-layout";

export function useIsMobile() {
  return useScreenLayout() === "mobile";
}
