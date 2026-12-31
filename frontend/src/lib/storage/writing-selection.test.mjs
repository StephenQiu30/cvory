import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { writingFragments, writingSelection, writingTarget } from "./writing-selection.ts";

test("同名片段只替换实际选择的字符，保留列表、标记、链接和其他原文", () => {
  const before =
    '<ol><li>整理周报</li><li><a href="/">周报</a><strong> 整理周报、核对周报。 </strong></li></ol>';
  const body = writingFragments(before);
  const from = body.text.lastIndexOf("周报");
  const quote = writingSelection(body, { from, to: from + 2, text: body.text, atStart: false });
  assert.equal(quote.index, 1);
  assert.equal(quote.source, "周报");
  assert.equal(quote.range_start, 7);
  assert.equal(quote.range_end, 9);
  assert.equal(
    quote.replace("$&<表>"),
    before.replace("核对周报", () => "核对$&amp;&lt;表&gt;")
  );
  const after = writingFragments(quote.replace("📄&清单"));
  const selected = writingSelection(after, quote.cursorAfter("📄&清单"));
  assert.equal(selected.index, 1);
  assert.equal(selected.source, "📄&清单");
  assert.equal(selected.range_start, 7);
  assert.equal(selected.replace("周报"), before);
  assert.equal(writingSelection(body, quote.cursorAfter("📄&清单")), undefined);
});

test("跨格式选区、链接、隐藏内容和失效光标不参与改写", () => {
  const body = writingFragments(
    '<p>甲<strong>乙</strong><a href="/">链接</a><span hidden>私</span><s style="display:none">藏</s>丙</p>'
  );
  const at = (from, to = from, atStart = false) => ({ from, to, atStart, text: body.text });
  assert.equal(body.fragments.length, 3);
  assert.equal(writingSelection(body, at(0, 2)), undefined);
  assert.equal(writingSelection(body, at(2, 4)), undefined);
  assert.equal(writingSelection(body, at(4, 5)), undefined);
  assert.equal(writingSelection(body, at(1)).source, "甲");
  assert.equal(writingSelection(body, at(1, 1, true)).source, "乙");
  assert.equal(writingSelection(body, { ...at(1), text: "过期" }), undefined);
  assert.equal(writingSelection(body, 2).source, "丙");
});

test("按解码后的 UTF-16 范围定位，保持两侧空白并拒绝半个代理对", () => {
  const body = writingFragments("<p>  甲&amp;📄乙  </p>");
  const cursor = { from: 4, to: 6, atStart: false, text: body.text };
  assert.equal(writingSelection(body, cursor).replace("文档"), "<p>  甲&amp;文档乙  </p>");
  assert.equal(writingSelection(body, { ...cursor, to: 5 }), undefined);
  assert.equal(writingSelection(body, { ...cursor, from: 0, to: 2 }), undefined);
});

test("云稿定位包含章节、条目和片段顺序", async () => {
  const path = ["sec-work", 1, "row", 2, 3];
  assert.equal(
    await writingTarget(...path),
    createHash("sha256").update(JSON.stringify(path)).digest("hex")
  );
  assert.notEqual(await writingTarget(...path), await writingTarget("sec-work", 1, "row", 0, 3));
});
