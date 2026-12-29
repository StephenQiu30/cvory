import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const hook = registerHooks({
  resolve(specifier, context, next) {
    const source =
      specifier === "@/lib/contract/contract"
        ? new URL("../contract/contract.ts", import.meta.url).href
        : specifier;
    return next(source, context);
  },
});
const { appendExampleHtml, getExamplesForSection } = await import("./writing-examples.ts");
hook.deregister();

test("getExamplesForSection falls back safely across custom and preset types", () => {
  const work = getExamplesForSection("work", "frontend");
  assert.ok(work.some((item) => item.role === "frontend"));

  assert.deepEqual(getExamplesForSection("education", "backend"), []);
  const custom = getExamplesForSection("custom", "all");
  assert.ok(custom.length > 0);
});

test("appendExampleHtml merges bullet lists cleanly and replaces empty HTML", () => {
  assert.equal(appendExampleHtml("<p></p>", "<ul><li>A</li></ul>"), "<ul><li>A</li></ul>");
  assert.equal(
    appendExampleHtml("<ul><li>One</li></ul>", "<ul><li>Two</li></ul>"),
    "<ul><li>One</li><li>Two</li></ul>"
  );
  assert.equal(appendExampleHtml("<p>Intro</p>", "<p>Next</p>"), "<p>Intro</p><p>Next</p>");
});
