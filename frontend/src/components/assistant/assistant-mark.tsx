import { useId } from "react";
import { cn } from "@/lib/utils";
import styles from "./assistant.module.css";

/** The folded corner and the little face belong only to the writing assistant. */
export function AssistantMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg
      className={cn(styles.mark, "size-7", className)}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={id + "ink"} cx=".68" cy=".78" r=".86">
          <stop stopColor="#162485" />
          <stop offset=".51" stopColor="#3545D9" />
          <stop offset=".78" stopColor="#6660FF" />
          <stop offset="1" stopColor="#AEA2FF" />
        </radialGradient>
        <linearGradient id={id + "rim"} x1=".08" y1=".2" x2=".91" y2=".87">
          <stop stopColor="white" stopOpacity=".92" />
          <stop offset=".47" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="#83EFFF" />
        </linearGradient>
        <linearGradient id={id + "paper"} x1=".3" y1="0" x2=".6" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#D7EEFF" />
        </linearGradient>
        <radialGradient id={id + "sky"} cx=".83" cy=".93" r=".61">
          <stop stopColor="#71FBFF" />
          <stop offset=".5" stopColor="#338CFF" stopOpacity=".8" />
          <stop offset="1" stopColor="#456BFF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="31" fill={"url(#" + id + "ink)"} />
      <circle cx="32" cy="32" r="31" fill={"url(#" + id + "sky)"} />
      <circle cx="32" cy="32" r="30" stroke={"url(#" + id + "rim)"} strokeWidth="1.5" />
      <path d="M9 19C21 1 46 0 55 18C40 6 24 9 9 19Z" fill="white" opacity=".32" />
      <g transform="rotate(-8 32 32)">
        <path
          d="M15 28C15 21 20 17 27 17H37L48 28V35C48 42 43 46 36 46H29L21 51V45C17 43 15 40 15 35Z"
          fill={"url(#" + id + "paper)"}
        />
        <path d="M37 17V23C37 26 39 28 42 28H48L37 17Z" fill="#9FAAFF" />
        <g className={styles.eyes} fill="#222673">
          <rect x="23.5" y="28" width="4.2" height="8" rx="2.1" />
          <rect x="34" y="28" width="4.2" height="8" rx="2.1" />
        </g>
      </g>
      <path d="M47 10Q48 16 54 17Q48 18 47 24Q46 18 40 17Q46 16 47 10Z" fill="#F1FFFF" />
    </svg>
  );
}
