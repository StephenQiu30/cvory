import assert from "node:assert/strict";
import test from "node:test";
import { DraftError, draftErrorMessage } from "./draft-error.ts";

test("only intentional draft errors reach the reader", () => {
  const fallback = "请稍后重试。";
  const hint = "请检查浏览器存储权限。";
  assert.equal(draftErrorMessage(new DraftError(hint), fallback), hint);
  for (const cause of [
    new Error("Private parser output"),
    new DOMException("Internal browser error"),
    { message: "Unexpected response", response: { data: { detail: "Internal server error" } } },
    "raw string",
    null,
  ]) {
    assert.equal(draftErrorMessage(cause, fallback), fallback);
  }
});
