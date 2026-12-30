import assert from "node:assert/strict";
import test from "node:test";
import {
  A4_HEIGHT_PX,
  buildSmartCompressionLadder,
  calculatePageMetrics,
  typographyStep,
} from "./smart-one-page.ts";

test("单步排版沿用控件档位，越界不改稿，自定义行距使用最近一档", () => {
  assert.equal(typographyStep({ font_size_pt: 12 }, "font_larger"), undefined);
  assert.equal(typographyStep({ line_height: 1.15 }, "lines_closer"), undefined);
  assert.deepEqual(typographyStep({ font_size_pt: 11 }, "font_smaller").patch, {
    font_size_pt: 10,
  });
  assert.deepEqual(typographyStep({ line_height: 1.42 }, "lines_wider").patch, {
    line_height: 1.5,
  });
  assert.deepEqual(typographyStep({ line_height: 1.42 }, "lines_closer").patch, {
    line_height: 1.4,
  });
});

test("calculatePageMetrics ignores subpixel jitter and counts multi-page overflow", () => {
  assert.deepEqual(calculatePageMetrics(A4_HEIGHT_PX), {
    pageCount: 1,
    contentHeightPx: A4_HEIGHT_PX,
    overflowPx: 0,
  });
  assert.deepEqual(calculatePageMetrics(A4_HEIGHT_PX + 2), {
    pageCount: 1,
    contentHeightPx: A4_HEIGHT_PX + 2,
    overflowPx: 0,
  });
  const twoPages = calculatePageMetrics(A4_HEIGHT_PX + 120);
  assert.equal(twoPages.pageCount, 2);
  assert.equal(twoPages.overflowPx, 120);
});

test("buildSmartCompressionLadder compresses spacing before line height and font size", () => {
  const ladder = buildSmartCompressionLadder(
    {
      font_family: "serif",
      font_size_pt: 11,
      line_height: 1.5,
      spacing: "relaxed",
      accent_color: "#1f4d3a",
    },
    { accent_color: "#1f4d3a" }
  );

  assert.ok(ladder.length > 5);
  assert.equal(ladder[0].spacing, "standard");
  assert.equal(ladder[0].font_size_pt, undefined);
  assert.equal(ladder[1].spacing, "compact");
  assert.equal(ladder[1].font_size_pt, undefined);
  assert.equal(ladder[2].line_height, 1.4);
  const last = ladder[ladder.length - 1];
  assert.equal(last.spacing, "compact");
  assert.equal(last.font_size_pt, 10);
  assert.equal(last.line_height, 1.15);
  assert.equal(last.accent_color, "#1f4d3a");
});

test("repeat printed top and bottom padding only after the first page", () => {
  assert.equal(calculatePageMetrics(A4_HEIGHT_PX, 68).pageCount, 1);
  assert.equal(calculatePageMetrics(A4_HEIGHT_PX * 2 - 68, 68).pageCount, 2);
  assert.equal(calculatePageMetrics(A4_HEIGHT_PX * 2 - 36, 68).pageCount, 3);
});
