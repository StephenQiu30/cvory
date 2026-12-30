import type { ResumeStyleSettings, StyleOverrides } from "@/lib/contract/contract";

export const A4_WIDTH_PX = (210 * 96) / 25.4;
export const A4_HEIGHT_PX = (297 * 96) / 25.4;
/** Ignore sub-pixel rounding drift near the exact A4 bottom boundary. */
export const PAGE_FIT_TOLERANCE_PX = 3;

export interface PaperPageMetrics {
  readonly pageCount: number;
  readonly contentHeightPx: number;
  readonly overflowPx: number;
  readonly nextSection?: string;
  readonly estimated?: boolean;
}

export function calculatePageMetrics(
  contentHeightPx: number,
  repeatedPaddingPx = 0
): PaperPageMetrics {
  const safeHeight = Number.isFinite(contentHeightPx) && contentHeightPx > 0 ? contentHeightPx : 0;
  if (safeHeight <= A4_HEIGHT_PX + PAGE_FIT_TOLERANCE_PX) {
    return {
      pageCount: 1,
      contentHeightPx: safeHeight,
      overflowPx: 0,
    };
  }
  // Chromium repeats the article padding on each printed fragment.
  const padding =
    Number.isFinite(repeatedPaddingPx) && repeatedPaddingPx >= 0 && repeatedPaddingPx < A4_HEIGHT_PX
      ? repeatedPaddingPx
      : 0;
  const pageCount = Math.max(
    1,
    Math.ceil((safeHeight - padding - PAGE_FIT_TOLERANCE_PX) / (A4_HEIGHT_PX - padding))
  );
  return {
    pageCount,
    contentHeightPx: safeHeight,
    overflowPx: Math.max(0, Math.round(safeHeight - A4_HEIGHT_PX)),
  };
}

export const FONT_SIZES = [9, 10, 11, 12] as const;
export const LINE_HEIGHTS = [1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.65, 1.75, 1.85, 2] as const;
const FONT_SIZE_STEPS: readonly (10 | 11)[] = [11, 10];

export function typographyStep(
  style: ResumeStyleSettings,
  action: "font_larger" | "font_smaller" | "lines_closer" | "lines_wider"
) {
  const { font_size_pt: size, line_height: height } = style;
  if (action === "font_larger" || action === "font_smaller") {
    const next =
      action === "font_larger"
        ? FONT_SIZES.find((n) => n > size)
        : FONT_SIZES.findLast((n) => n < size);
    return (
      next && {
        label: "字号",
        before: size + " pt",
        after: next + " pt",
        patch: { font_size_pt: next },
      }
    );
  }
  const next =
    action === "lines_wider"
      ? LINE_HEIGHTS.find((n) => n > height)
      : LINE_HEIGHTS.findLast((n) => n < height);
  return (
    next && {
      label: "行距",
      before: height + " 倍",
      after: next + " 倍",
      patch: { line_height: next },
    }
  );
}

/**
 * Generates progressively tighter typography overrides while preserving readability first:
 * spacing -> line_height -> font_size_pt (bounded strictly inside contract v1 limits).
 */
export function buildSmartCompressionLadder(
  effective: ResumeStyleSettings,
  currentOverrides: StyleOverrides
): readonly StyleOverrides[] {
  const steps: StyleOverrides[] = [];
  const seen = new Set<string>();

  const pushUnique = (candidate: StyleOverrides) => {
    const key = JSON.stringify({
      font_family: candidate.font_family ?? null,
      font_size_pt: candidate.font_size_pt ?? null,
      line_height: candidate.line_height ?? null,
      spacing: candidate.spacing ?? null,
      accent_color: candidate.accent_color ?? null,
    });
    if (!seen.has(key)) {
      seen.add(key);
      steps.push(candidate);
    }
  };

  if (effective.spacing === "relaxed") {
    pushUnique({ ...currentOverrides, spacing: "standard" });
    pushUnique({ ...currentOverrides, spacing: "compact" });
  } else if (effective.spacing === "standard") {
    pushUnique({ ...currentOverrides, spacing: "compact" });
  }

  for (const lh of LINE_HEIGHTS.toReversed()) {
    if (lh < effective.line_height - 0.01) {
      pushUnique({
        ...currentOverrides,
        spacing: "compact",
        line_height: lh,
      });
    }
  }

  for (const fs of FONT_SIZE_STEPS) {
    if (fs < effective.font_size_pt) {
      const startLh = Math.min(effective.line_height, 1.3);
      for (const lh of [startLh, 1.25, 1.2, 1.15]) {
        const roundedLh = Math.round(lh * 100) / 100;
        if (roundedLh >= 1.1 && roundedLh <= effective.line_height) {
          pushUnique({
            ...currentOverrides,
            spacing: "compact",
            font_size_pt: fs,
            line_height: roundedLh,
          });
        }
      }
    }
  }

  return steps;
}
