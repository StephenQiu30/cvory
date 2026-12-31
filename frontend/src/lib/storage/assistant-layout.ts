export type Mode = "docked" | "floating";
export type Handle = "width" | "height" | "move" | "corner";
export type Viewport = { width: number; height: number; left: number; top: number };

export type Layout = {
  mode: Mode;
  rail: number;
  width: number;
  height: number;
  x: number;
  y: number;
};

export const defaultLayout: Layout = {
  mode: "docked",
  rail: 380,
  width: 400,
  height: 600,
  x: 1,
  y: 1,
};
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Only geometry is persisted. Treat stale, partial or corrupt settings as defaults. */
export function readLayout(value: string | null): Layout {
  try {
    const v = JSON.parse(value ?? "null");
    if (
      v &&
      ["docked", "floating"].includes(v.mode) &&
      [v.rail, v.width, v.height, v.x, v.y].every(Number.isFinite)
    ) {
      return {
        mode: v.mode,
        rail: v.rail,
        width: v.width,
        height: v.height,
        x: clamp(v.x, 0, 1),
        y: clamp(v.y, 0, 1),
      };
    }
  } catch {
    /* Fall through. */
  }
  return defaultLayout;
}

export function panelBounds(view: Viewport, layout: Layout) {
  const floating = layout.mode === "floating";
  // Never squeeze the desktop form into its phone layout.
  const wide = view.width >= 1180;
  const split = !floating && wide;
  const gap = floating
    ? Math.min(view.width / 2, view.height / 2, view.width <= 820 || view.height < 520 ? 10 : 20)
    : 0;
  const maxWidth = Math.min(640, view.width - 2 * gap - (split ? 821 : 0));
  const minWidth = !floating && view.width <= 480 ? maxWidth : Math.min(316, maxWidth);
  const maxHeight = view.height - 2 * gap;
  const minHeight = Math.min(328, maxHeight);
  const width = clamp(floating ? layout.width : layout.rail, minWidth, maxWidth);
  const height = floating ? clamp(layout.height, minHeight, maxHeight) : view.height;
  const travelX = Math.max(0, view.width - width - 2 * gap);
  const travelY = Math.max(0, maxHeight - height);
  const left = view.left + gap + (floating ? Math.round(travelX * layout.x) : travelX);
  const top = view.top + gap + Math.round(travelY * layout.y);
  return { wide, split, left, top, width, height, minWidth, maxWidth, minHeight, maxHeight, gap };
}

/** Resize from the left and bottom, keeping the opposite edges anchored. */
export function adjustLayout(
  layout: Layout,
  view: Viewport,
  handle: Handle,
  dx: number,
  dy: number
): Layout {
  const b = panelBounds(view, layout);
  if (layout.mode === "docked") {
    return { ...layout, rail: clamp(b.width - dx, b.minWidth, b.maxWidth) };
  }
  const x = b.left - view.left - b.gap,
    y = b.top - view.top - b.gap;
  const width =
    handle === "width" || handle === "corner"
      ? clamp(b.width - dx, b.minWidth, Math.min(b.maxWidth, b.width + x))
      : b.width;
  const height =
    handle === "height" || handle === "corner"
      ? clamp(b.height + dy, b.minHeight, b.maxHeight - y)
      : b.height;
  const availX = view.width - 2 * b.gap - width,
    availY = b.maxHeight - height;
  const nextX = handle === "move" ? x + dx : x + b.width - width;
  return {
    ...layout,
    width: width === b.width ? layout.width : width,
    height: height === b.height ? layout.height : height,
    x: availX ? clamp(nextX / availX, 0, 1) : layout.x,
    y: availY ? clamp((y + (handle === "move" ? dy : 0)) / availY, 0, 1) : layout.y,
  };
}
