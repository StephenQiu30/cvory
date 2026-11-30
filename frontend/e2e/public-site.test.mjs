import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "parse5";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:4396";
const canonical = process.env.TEST_CANONICAL_ORIGIN || base;
const publicPaths = [
  "/",
  "/templates/classic-single",
  "/templates/compact-single",
  "/templates/chinese-letter",
];

function elements(node, tag) {
  return [
    ...(node.tagName === tag ? [node] : []),
    ...(node.childNodes || []).flatMap((child) => elements(child, tag)),
  ];
}
function attr(node, name) {
  return node.attrs.find((a) => a.name === name)?.value;
}
function textOf(node) {
  return node.value ?? (node.childNodes || []).map(textOf).join("");
}

test("公开目录、网页元数据和可见答复一致", async () => {
  const sitemap = await (await fetch(base + "/sitemap.xml")).text();
  assert.deepEqual(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort(),
    publicPaths.map((p) => canonical + p).sort()
  );
  const llms = await (await fetch(base + "/llms.txt")).text();
  const robots = await (await fetch(base + "/robots.txt")).text();
  assert.match(robots, /User-Agent: \*/i);
  assert.ok(robots.includes("Sitemap: " + canonical + "/sitemap.xml"));
  const titles = new Set();
  for (const path of publicPaths) {
    const res = await fetch(base + path, { headers: { "User-Agent": "Googlebot" } });
    assert.equal(res.status, 200);
    const doc = parse(await res.text());
    const [head] = elements(doc, "head");
    const meta = elements(head, "meta");
    const value = (name) =>
      attr(
        meta.find((n) => attr(n, "name") === name || attr(n, "property") === name),
        "content"
      );
    assert.equal(
      value("robots"),
      process.env.TEST_INDEXABLE === "true" ? "index, follow" : "noindex, follow"
    );
    assert.equal(value("og:url"), canonical + path);
    assert.equal(
      attr(
        elements(head, "link").find((n) => attr(n, "rel") === "canonical"),
        "href"
      ),
      canonical + path
    );
    assert.equal(value("twitter:card"), "summary_large_image");
    assert.ok(value("description"));
    titles.add(textOf(elements(head, "title")[0]));
    assert.ok(llms.includes(`(${canonical}${path})`));
    const schema = JSON.parse(
      textOf(elements(doc, "script").find((n) => attr(n, "type") === "application/ld+json"))
    );
    if (path === "/") {
      const faq = schema["@graph"].find((n) => n["@type"] === "FAQPage").mainEntity;
      assert.deepEqual(
        faq.map((n) => n.name),
        elements(doc, "dt").map(textOf)
      );
      assert.deepEqual(
        faq.map((n) => n.acceptedAnswer.text),
        elements(doc, "dd").map(textOf)
      );
      for (const q of faq) assert.ok(llms.includes(q.acceptedAnswer.text));
      const png = await fetch(base + new URL(value("og:image")).pathname);
      assert.equal(png.headers.get("content-type"), "image/png");
      const bytes = Buffer.from(await png.arrayBuffer());
      assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1200, 630]);
    } else {
      assert.equal(schema.itemListElement.at(-1).item, canonical + path);
    }
  }
  assert.equal(titles.size, publicPaths.length);
});

test("私人工作区禁止索引，未知模板返回 404", async () => {
  for (const path of [
    "/resumes",
    "/resume/test-draft",
    "/share/test-token",
    "/print/render",
    "/print/test-draft",
  ]) {
    const res = await fetch(base + path);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("x-robots-tag"), /noindex/);
    const [head] = elements(parse(await res.text()), "head");
    assert.ok(
      elements(head, "meta").some(
        (n) => attr(n, "name") === "robots" && attr(n, "content").includes("noindex")
      )
    );
    assert.ok(!elements(head, "link").some((n) => attr(n, "rel") === "canonical"));
  }
  assert.equal((await fetch(base + "/templates/unknown-template")).status, 404);
});
