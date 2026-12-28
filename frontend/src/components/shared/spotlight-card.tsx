"use client";
import { useSyncExternalStore, type ReactNode } from "react";
import Spotlight from "@/components/react-bits/SpotlightCard";

const query =
  "screen and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)";
function subscribe(update: () => void) {
  const media = matchMedia(query);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
export function SpotlightCard({ children }: { children?: ReactNode }) {
  const enabled = useSyncExternalStore(
    subscribe,
    () => matchMedia(query).matches,
    () => false
  );
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-clip rounded-[inherit] print:hidden"
    >
      {children}
      {enabled && (
        <Spotlight
          data-spotlight=""
          spotlightColor="var(--foreground)"
          intensity={0.14}
          spotlightSize={280}
          borderGlow={0.36}
          proximity={12}
          className="absolute! inset-0 rounded-[inherit]! bg-transparent! p-0! shadow-none!"
          style={{ "--spotlight-card-border": "transparent" } as React.CSSProperties}
        />
      )}
    </div>
  );
}
