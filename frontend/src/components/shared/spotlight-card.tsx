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
function useSpotlightEnabled() {
  return useSyncExternalStore(
    subscribe,
    () => matchMedia(query).matches,
    () => false
  );
}

export function WordmarkLight() {
  const enabled = useSpotlightEnabled();
  if (!enabled) return null;
  return (
    <Spotlight
      spotlightColor="var(--foreground)"
      intensity={0.48}
      spotlightSize={215}
      smoothing={0.38}
      softness={0.92}
      borderGlow={0}
      proximity={48}
      flare={false}
      className="absolute! inset-0 rounded-none! bg-transparent! p-0! shadow-none!"
      style={{ "--spotlight-card-border": "transparent" } as React.CSSProperties}
    />
  );
}

export function SpotlightCard({
  children,
  cover = false,
}: {
  children?: ReactNode;
  cover?: boolean;
}) {
  const enabled = useSpotlightEnabled();
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-clip print:hidden ${cover ? "rounded-md" : "-z-10 rounded-[inherit]"}`}
    >
      {children}
      {enabled && (
        <Spotlight
          data-spotlight=""
          spotlightColor="var(--foreground)"
          intensity={cover ? 0.055 : 0.14}
          spotlightSize={280}
          borderGlow={cover ? 0.2 : 0.36}
          proximity={12}
          className="absolute! inset-0 rounded-[inherit]! bg-transparent! p-0! shadow-none!"
          style={{ "--spotlight-card-border": "transparent" } as React.CSSProperties}
        />
      )}
    </div>
  );
}
