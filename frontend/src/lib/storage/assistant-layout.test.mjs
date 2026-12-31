import assert from "node:assert/strict";
import test from "node:test";
import { adjustLayout, defaultLayout, panelBounds, readLayout } from "./assistant-layout.ts";

const desktop = { width: 1280, height: 900, left: 0, top: 0 };
const floating = Object.freeze({ ...defaultLayout, mode: "floating", x: 0.5, y: 0.5 });

test("偏好缺失、损坏、字段不全或数值非有限时回退到默认停靠", () => {
  for (const value of [
    null,
    "{",
    "null",
    "[]",
    JSON.stringify({ ...floating, mode: "obsolete" }),
    JSON.stringify({ ...floating, x: undefined }),
    JSON.stringify({ ...floating, height: "600" }),
    JSON.stringify({ ...floating, rail: null }),
    '{"mode":"floating","rail":380,"width":1e999,"height":600,"x":0,"y":1}',
  ]) {
    assert.deepEqual(readLayout(value), defaultLayout, value);
  }
});

test("只恢复布局字段，归一化越界位置，异常尺寸按可视区限制", () => {
  const stored = { ...floating, x: -3, y: 2, width: -1, height: 1e8 };
  const layout = readLayout(JSON.stringify({ ...stored, open: true, prompt: "草稿", resume: {} }));
  assert.deepEqual(layout, { ...stored, x: 0, y: 1 });
  const bounds = panelBounds(desktop, layout);
  assert.equal(bounds.width, 316);
  assert.equal(bounds.height, 860);
  assert.equal(bounds.left, 20);
  assert.equal(bounds.top, 20);
});

test("停靠默认宽 380，宽屏至少保留 821 给正文，临界点以下覆盖显示", () => {
  assert.equal(defaultLayout.mode, "docked");
  assert.equal(panelBounds(desktop, defaultLayout).width, 380);
  for (const width of [1179, 1180, 1280, 1920]) {
    const view = { ...desktop, width };
    const wide = adjustLayout(defaultLayout, view, "width", -2000, 0);
    const bounds = panelBounds(view, wide);
    assert.equal(bounds.split, width >= 1180);
    assert.equal(bounds.left + bounds.width, width);
    assert.equal(bounds.height, view.height);
    assert.equal(wide.rail, width >= 1180 ? Math.min(width - 821, 640) : 640);
    assert.equal(adjustLayout(wide, view, "width", 2000, 0).rail, 316);
  }
});

test("切换模式再序列化，停靠宽度和浮窗尺寸位置各自保留", () => {
  const docked = adjustLayout(defaultLayout, desktop, "width", -42, 0);
  const moved = adjustLayout({ ...docked, mode: "floating" }, desktop, "move", -100, -80);
  const resized = adjustLayout(moved, desktop, "corner", -50, 60);
  const saved = readLayout(JSON.stringify({ ...resized, mode: "docked" }));
  assert.equal(panelBounds(desktop, saved).width, 422);
  const restored = panelBounds(desktop, { ...saved, mode: "floating" });
  assert.equal(restored.split, false);
  assert.equal(restored.width, 450);
  assert.equal(restored.height, 660);
  assert.equal(restored.left, 710);
  assert.equal(restored.top, 200);
});

test("拖动以可视区为原点，越界贴边，换屏后按相对位置恢复", () => {
  const view = { ...desktop, left: 44, top: 115 };
  const moved = adjustLayout(floating, view, "move", 210, -65);
  assert.deepEqual(moved, { ...floating, x: 0.75, y: 0.25 });
  const restored = panelBounds({ ...view, width: 1080, height: 800 }, moved);
  assert.equal(restored.left, view.left + 20 + 480);
  assert.equal(restored.top, view.top + 20 + 40);
  for (const direction of [-1, 1]) {
    const delta = direction * 3000;
    const edge = panelBounds(view, adjustLayout(moved, view, "move", delta, delta));
    assert.equal(edge.left, view.left + (direction < 0 ? 20 : view.width - 20 - edge.width));
    assert.equal(edge.top, view.top + (direction < 0 ? 20 : view.height - 20 - edge.height));
  }
});

test("拖左缘、底边和左下角始终固定右上角，两条边只响应各自方向", () => {
  const view = { ...desktop, left: 23, top: 47 };
  const before = panelBounds(view, floating);
  for (const [handle, dx, dy, width, height] of [
    ["width", -50, 100, 450, 600],
    ["height", -50, 100, 400, 700],
    ["corner", -50, 100, 450, 700],
    ["corner", 3000, -3000, 316, 328],
    ["corner", -3000, 3000, 640, 730],
  ]) {
    const after = panelBounds(view, adjustLayout(floating, view, handle, dx, dy));
    assert.equal(after.width, width);
    assert.equal(after.height, height);
    assert.equal(after.left + after.width, before.left + before.width);
    assert.equal(after.top, before.top);
  }
  const bottomLeft = { ...floating, x: 0, y: 1 };
  assert.deepEqual(adjustLayout(bottomLeft, view, "corner", -100, 100), bottomLeft);
});

test("窄屏或低矮横屏缩小浮窗留白，单边受限时另一方向仍可移动", () => {
  for (const [width, height, gap] of [
    [820, 900, 10],
    [821, 900, 20],
    [1280, 520, 20],
    [1280, 519, 10],
  ]) {
    const view = { ...desktop, width, height };
    const before = panelBounds(view, floating);
    const moved = adjustLayout(floating, view, "move", -24, 16);
    const after = panelBounds(view, moved);
    assert.equal(before.gap, gap);
    assert.equal(after.left, before.left - 24);
    assert.equal(after.top, height === 900 ? before.top + 16 : gap);
    assert.equal(after.height, Math.min(floating.height, height - 2 * gap));
    assert.equal(moved.height, floating.height);
  }
});

test("手机键盘压缩可视区时停靠贴右，浮窗完整可见且保留桌面偏好", () => {
  for (const width of [390, 320]) {
    const view = { width, height: 280, left: 12, top: 190 };
    const docked = panelBounds(view, defaultLayout);
    assert.equal(docked.split, false);
    assert.ok(docked.left >= view.left);
    assert.equal(docked.left + docked.width, view.left + width);
    assert.equal(docked.top, view.top);
    assert.equal(docked.height, view.height);
    const bounds = panelBounds(view, floating);
    assert.equal(bounds.left, view.left + 10);
    assert.equal(bounds.top, view.top + 10);
    assert.equal(bounds.width, width - 20);
    assert.equal(bounds.height, view.height - 20);
    assert.deepEqual(adjustLayout(floating, view, "move", 12, -24), floating);
    assert.deepEqual(adjustLayout(floating, view, "corner", -80, 80), floating);
  }
});
