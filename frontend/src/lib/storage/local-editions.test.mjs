import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/lib/"))
      return next(new URL("../" + specifier.slice(6) + ".ts", import.meta.url).href, context);
    if (/^\.{1,2}\/[a-z/-]+$/.test(specifier) && context.parentURL?.includes("/src/lib/"))
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { createEmptyResumeContent, MAX_NAMED_EDITIONS, resumeJsonBackupSchema } =
  await import("../contract/contract.ts");
const { getLocalDraftById, saveLocalDraft, duplicateLocalDraft, deleteLocalDraft } =
  await import("./local-drafts.ts");
const { snapshotEdition, updateEditions } = await import("./local-editions.ts");
const { STORAGE_KEY } = await import("./draft-cache.ts");
const { edition } = await import("./authoring.ts");
const { PAPER_SCHEMES, matchingScheme, resolveEffectiveStyle, RESUME_TEMPLATE_PRESETS } =
  await import("../templates/presets.ts");
hooks.deregister();

const fixture = {
  contract_version: 1,
  id: "draft-fixture",
  version: 3,
  title: "虚构产品稿",
  template_id: "classic-single",
  content: createEmptyResumeContent(),
  updated_at: "2026-01-01T00:00:00.000Z",
};

function storage(t) {
  const data = new Map([[STORAGE_KEY, JSON.stringify([fixture])]]);
  globalThis.window = {
    localStorage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
    },
    dispatchEvent() {},
  };
  t.after(() => {
    delete globalThis.window;
  });
  return () => getLocalDraftById(fixture.id);
}

test("all scene settings round trip without a template or schema change", () => {
  for (const scheme of PAPER_SCHEMES) {
    assert.ok(RESUME_TEMPLATE_PRESETS.some((p) => p.id === scheme.recommended));
    for (const template of RESUME_TEMPLATE_PRESETS) {
      const data = resumeJsonBackupSchema.parse({
        ...fixture,
        template_id: template.id,
        content: { ...fixture.content, style_overrides: scheme.style },
      });
      assert.deepEqual(
        resolveEffectiveStyle(template.id, data.content.style_overrides),
        scheme.style
      );
      assert.equal(matchingScheme(data.content.style_overrides)?.id, scheme.id);
      assert.equal(matchingScheme({ ...scheme.style, spacing: null }), undefined);
    }
  }
});

test("named editions are bounded and private, never evict a manual checkpoint or change sync metadata", (t) => {
  const read = storage(t);
  const base = read();
  assert.ok(updateEditions(base, { name: "  " }));
  for (let i = 0; i < MAX_NAMED_EDITIONS; i++)
    assert.equal(updateEditions(base, { name: "  岗位 " + i + "  " }), null);
  assert.ok(updateEditions(base, { name: "超额" }));
  const full = read();
  assert.equal(full.named_editions.length, MAX_NAMED_EDITIONS);
  assert.equal(full.named_editions.at(-1).name, "岗位 0");
  assert.equal(full.updated_at, base.updated_at);
  assert.equal(full.version, base.version);
  assert.equal(full.pending_sync, undefined);
  const auto = snapshotEdition(
    {
      ...full,
      owner_id: "owner",
      remote_id: "account",
      share_token: "hidden",
      pending_sync: "edit",
    },
    "导入替换前"
  );
  assert.deepEqual(Object.keys(auto).sort(), [
    "content",
    "id",
    "name",
    "saved_at",
    "template_id",
    "title",
  ]);
  assert.equal(saveLocalDraft({ ...full, title: "新稿", previous_edition: auto }, full), true);
  assert.ok(updateEditions(base, { name: "过时" }));
  assert.deepEqual(edition(read().previous_edition), edition(base));
  assert.equal(read().named_editions.length, MAX_NAMED_EDITIONS);
  assert.equal(resumeJsonBackupSchema.parse(read()).named_editions, undefined);
  assert.equal(resumeJsonBackupSchema.parse(read()).previous_edition, undefined);
  const copy = duplicateLocalDraft(base.id);
  assert.equal(copy.named_editions, undefined);
  assert.equal(copy.previous_edition, undefined);
  assert.equal(updateEditions(read(), { remove: auto.id }), null);
  assert.equal(read().previous_edition, undefined);
  assert.equal(updateEditions(read(), { remove: full.named_editions[0].id }), null);
  assert.equal(read().named_editions.length, MAX_NAMED_EDITIONS - 1);
  deleteLocalDraft(read());
  assert.equal(read(), null);
  assert.ok(updateEditions(base, { name: "已删除" }));
});

test("a full browser cache cannot report a successful version save", (t) => {
  const read = storage(t);
  const base = read();
  window.localStorage.setItem = () => {
    throw Error("quota");
  };
  assert.ok(updateEditions(base, { name: "不应保存" }));
  assert.deepEqual(read(), base);
});

test("stale writes cannot replace another page's edit or revive a deleted draft", (t) => {
  const read = storage(t);
  const base = read();
  assert.ok(saveLocalDraft({ ...base, title: "另一页" }, base));
  assert.equal(saveLocalDraft({ ...base, title: "旧页" }, base), false);
  assert.throws(() => deleteLocalDraft(base), /已保留/);
  assert.equal(read().title, "另一页");
  const current = read();
  deleteLocalDraft(current);
  assert.equal(saveLocalDraft(current, current), false);
  assert.equal(read(), null);
});

test("editing another draft does not invalidate the original draft", (t) => {
  const read = storage(t);
  const base = read();
  duplicateLocalDraft(base.id);
  assert.ok(saveLocalDraft({ ...base, title: "本页" }, base));
  assert.equal(JSON.parse(window.localStorage.getItem(STORAGE_KEY)).length, 2);
});

test("oversized fields remain readable but cannot be sent", (t) => {
  storage(t);
  const { content } = fixture;
  for (const [key, max] of [
    ["full_name", 80],
    ["phone", 40],
    ["email", 120],
  ]) {
    const value = "𠮷".repeat(max);
    const input = { ...content, basics: { ...content.basics, [key]: value } };
    assert.ok(resumeJsonBackupSchema.shape.content.safeParse(input).success);
    input.basics[key] += "a";
    assert.equal(resumeJsonBackupSchema.shape.content.safeParse(input).success, false);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([{ ...fixture, content: input }]));
    assert.equal(getLocalDraftById(fixture.id).content.basics[key], value + "a");
  }
});

test("department uses Unicode code points and accepts a cleared field", () => {
  const item = { id: "role", department: "" };
  const content = {
    ...fixture.content,
    sections: [{ id: "s", title: "工作", type: "work", items: [item] }],
  };
  for (const size of [0, 160, 161]) {
    item.department = "𠮷".repeat(size);
    assert.equal(resumeJsonBackupSchema.shape.content.safeParse(content).success, size <= 160);
  }
});
