import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(
      specifier === "@/lib/contract/contract"
        ? new URL("../contract/contract.ts", import.meta.url).href
        : specifier,
      context
    );
  },
});
const { editorCommand } = await import("./editor-commands.ts");

test("问候、选段任务和采纳提示在本地处理，不能误用其他条目的指令", () => {
  for (const text of ["你好，你能帮我做什么？", "帮助", "采纳", "应用这条建议"]) {
    assert.equal(editorCommand(text, []).type, "message", text);
  }
  for (const [text, action] of [
    ["请帮我润色一下选中的这句话", "rewrite"],
    ["把这段话写得更精炼一些", "rewrite"],
    ["根据 JD 优化这句", "tailor"],
    ["帮我对照岗位要求改写这段经历", "tailor"],
    ["请帮我把这段经历改成 STAR 格式", "rewrite"],
    ["这段经历有哪些地方需要核实？", "evidence"],
    ["针对这段经历模拟面试，问我一个问题", "interview"],
  ]) {
    assert.deepEqual(editorCommand(text, []), { type: "action", action }, text);
  }
  assert.equal(editorCommand("帮我把第二条项目经历里面的职责写得简洁些", []).type, "message");
  assert.notEqual(editorCommand("不要改写这句话", []).action, "rewrite");
});
const { blankResume, emptyPaperExample } = await import("../templates/samples.ts");
const { downloadStem, suggestedDownloadName } = await import("./download-name.ts");
const { workFields, createEmptyResumeContent, getBasicHeader, hasVisibleResumeContent } =
  await import("../contract/contract.ts");
const {
  addToContent,
  monthInput,
  normalizeMonth,
  dateIssue,
  nextSection,
  nextPaperAction,
  blankItem,
  canAdd,
  previewSelection,
  edition,
  proofread,
  publicSectionCount,
  replaceItem,
  resolveSelection,
  sameEdition,
  sameRevision,
  selectionFieldId,
  startSelection,
} = await import("./authoring.ts");
const { draftStorageIssue, readAllDrafts, mutateDrafts, STORAGE_KEY } =
  await import("./draft-cache.ts");
hooks.deregister();

test("助手只定位可见章节和存在的条目，不通过标题猜测重复章节", () => {
  const work = {
    type: "work",
    id: "s1",
    visible: true,
    title: "实习",
    items: [{ id: "a" }, { id: "b" }],
  };
  const hidden = { ...work, id: "s2", visible: false, title: "内部经历" };
  const custom = { ...work, id: "s3", type: "custom" };
  assert.deepEqual(editorCommand("带我去第二条工作经历", [work, hidden]).target, {
    sectionId: "s1",
    itemId: "b",
    field: "title",
  });
  for (const request of ["帮我去第二条工作经历的部门", "打开实习第２段的部门名称"]) {
    assert.deepEqual(editorCommand(request, [work, hidden]).target, {
      sectionId: "s1",
      itemId: "b",
      field: "department",
    });
  }
  assert.equal(editorCommand("第二段工作经历的城市", [work]).target.field, "location");
  assert.equal(editorCommand("第二条部门", [work], work).target.itemId, "b");
  assert.equal(editorCommand("第一条工作经历", [{ ...work, items: [] }]).type, "message");
  for (const request of [
    "工作经历的部门",
    "第0条工作经历",
    "打开教育经历和工作经历",
    "请不要打开第二条工作经历",
    "第十一条工作经历",
    "打开第二条工作经历的学校",
    "第一条工作经历和第二条工作经历",
    "请帮我把第二份实习里的周报改一下",
  ]) {
    assert.equal(editorCommand(request, [work]).type, "message", request);
  }
  assert.equal(editorCommand("第二条工作经历的部门", [hidden]).type, "message");
  assert.equal(editorCommand("实习第３条", [work]).type, "message");
  assert.equal(editorCommand("打开实习", [work, custom]).type, "message");
  assert.equal(editorCommand("打开工作经历", [hidden]).type, "message");
  assert.equal(editorCommand("去填写邮箱", [work]).target.field, "email");
  assert.equal(editorCommand("请帮我改写这段经历", [work]).action, "rewrite");
  assert.equal(editorCommand("帮我把行距调大一点", [work]).action, "lines_wider");
  assert.equal(editorCommand("请删除工作经历", [work]).type, "message");
  assert.equal(editorCommand("不知道在哪检查文档布局", [work]).type, "request");
});

function sample() {
  const content = createEmptyResumeContent();
  const work = content.sections.find((s) => s.type === "work");
  const rows = ["a", "b"].map((id) => ({ ...blankItem(id), title: "同名单位" }));
  return { ...content, sections: [{ ...work, visible: true, items: rows }] };
}

test("a new section is a separate trial, rejects empty text and inverted dates", () => {
  const content = sample();
  const section = {
    id: "custom",
    title: "作品",
    type: "custom",
    visible: true,
    items: [],
    rich_text_html: "",
  };
  const addition = { section, createSection: true, item: blankItem("row") };
  assert.equal(canAdd(addition), false);
  addition.item.content_html = "<p> </p>";
  assert.equal(canAdd(addition), false);
  addition.item.title = "纸本";
  addition.item.start_month = "2024-12";
  addition.item.end_month = "2024-02";
  assert.equal(canAdd(addition), false);
  addition.item.is_current = true;
  assert.equal(canAdd(addition), true);
  const preview = addToContent(content, addition);
  assert.equal(content.sections.length, 1);
  assert.equal(section.items.length, 0);
  assert.equal(preview.sections.at(-1).items[0].id, "row");
  assert.equal(publicSectionCount(preview), 2);
});

test("selection and editing follow stable IDs even for repeated labels and hidden sections", () => {
  const content = sample();
  const s = content.sections[0];
  const position = { sectionId: s.id, itemId: "b", field: "subtitle" };
  assert.deepEqual(resolveSelection(content, position), position);
  const edited = replaceItem(s, { ...s.items[1], subtitle: "设计" });
  assert.deepEqual(
    edited.items.map((i) => i.subtitle),
    ["", "设计"]
  );
  assert.equal(selectionFieldId(position), "entry-subtitle");
  assert.equal(
    resolveSelection({ ...content, sections: [{ ...s, items: s.items.slice(0, 1) }] }, position)
      .itemId,
    "a"
  );
  assert.deepEqual(
    resolveSelection({ ...content, sections: [{ ...s, visible: false }] }, position),
    startSelection
  );
});

test("proofreading distinguishes missing contact from a blocking format error and skips hidden rows", () => {
  const content = sample();
  assert.equal(proofread(createEmptyResumeContent())[0].blocking, true);
  assert.equal(proofread(content)[0].blocking, false);
  content.basics.email = "格式错误";
  const s = content.sections[0];
  Object.assign(s.items[1], { start_month: "2024-03", end_month: "2024-01" });
  assert.deepEqual(
    proofread(content).map((i) => [i.itemId, i.field, i.blocking]),
    [
      [undefined, "email", true],
      ["b", "end_month", true],
    ]
  );
  content.basics.email = "editor@example.org";
  s.visible = false;
  assert.deepEqual(proofread(content), []);
});

test("history never captures sync or share metadata, save acknowledgements keep a trial valid", () => {
  const draft = {
    id: "d",
    owner_id: "user",
    remote_id: "r",
    template_id: "classic-single",
    version: 4,
    title: "样本",
    content: sample(),
    pending_sync: "s",
    share_token: "secret",
  };
  assert.deepEqual(Object.keys(edition(draft)).sort(), ["content", "template_id", "title"]);
  assert.equal(
    sameRevision(draft, { ...structuredClone(draft), version: 5, pending_sync: undefined }),
    true
  );
  for (const patch of [
    { owner_id: "other" },
    { id: "d2" },
    { remote_id: "r2" },
    { title: "修改" },
    { content: createEmptyResumeContent() },
  ])
    assert.equal(sameRevision(draft, { ...draft, ...patch }), false);
});

test("history ignores reordered JSON properties but tracks section, entry and format changes", () => {
  const content = sample();
  const before = {
    title: "履历",
    template_id: "classic-single",
    content: {
      ...content,
      style_overrides: { spacing: "compact", font_size_pt: 10, font_family: "serif" },
    },
  };
  const stored = structuredClone(before);
  stored.content.style_overrides = { font_family: "serif", font_size_pt: 10, spacing: "compact" };
  assert.equal(sameEdition(before, stored), true);
  stored.content.sections[0].items.reverse();
  assert.equal(sameEdition(before, stored), false);
  stored.content.sections[0].items.reverse();
  stored.content.style_overrides.spacing = "relaxed";
  assert.equal(sameEdition(before, stored), false);
});

test("cache never overwrites unreadable records, duplicate IDs or a later tab's edit", (t) => {
  const valid = {
    id: "d",
    contract_version: 1,
    version: 1,
    updated_at: "2025-01-01",
    template_id: "classic-single",
    title: "样本",
    content: sample(),
  };
  let raw = null;
  globalThis.window = {
    localStorage: {
      getItem(key) {
        assert.equal(key, STORAGE_KEY);
        return raw;
      },
      setItem(key, value) {
        assert.equal(key, STORAGE_KEY);
        raw = value;
      },
    },
    dispatchEvent() {},
  };
  t.after(() => {
    delete globalThis.window;
  });
  assert.deepEqual(readAllDrafts(), []);
  assert.equal(
    mutateDrafts(() => [valid]),
    true
  );
  assert.equal(
    mutateDrafts((rows) => {
      raw = JSON.stringify([{ ...valid, title: "另页修改" }]);
      readAllDrafts();
      return rows.slice();
    }),
    false
  );
  assert.equal(JSON.parse(raw)[0].title, "另页修改");
  const old = {
    ...valid,
    id: "other",
    custom: "legacy",
    content: { basics: { full_name: "示例" }, sections: [] },
  };
  raw = JSON.stringify([valid, old]);
  const records = readAllDrafts();
  assert.equal(draftStorageIssue(), null);
  assert.deepEqual(records.find((r) => r.id === "other").content.basics.custom_fields, []);
  assert.equal(
    mutateDrafts((rows) => rows.map((r) => (r.id === valid.id ? { ...r, title: "修改" } : r))),
    true
  );
  assert.deepEqual(
    JSON.parse(raw).find((r) => r.id === "other"),
    old
  );
  for (const content of [
    { ...valid.content, basics: { ...valid.content.basics, custom_fields: null } },
    { ...valid.content, sections: [{ ...valid.content.sections[0], items: [null] }] },
  ]) {
    const mixed = JSON.stringify([valid, { ...old, content }]);
    raw = mixed;
    assert.deepEqual(
      readAllDrafts().map((r) => r.id),
      [valid.id]
    );
    assert.match(draftStorageIssue(), /暂停写入/);
    assert.equal(
      mutateDrafts(() => [valid]),
      false
    );
    assert.equal(raw, mixed);
  }
  for (const bad of [
    "{",
    "{}",
    JSON.stringify([valid, valid]),
    JSON.stringify([valid, { contract_version: 2 }]),
  ]) {
    raw = bad;
    readAllDrafts();
    assert.equal(
      mutateDrafts(() => [valid]),
      false
    );
    assert.equal(raw, bad);
  }
});

test("numeric keyboards can enter dates without a hyphen and still backspace", () => {
  assert.deepEqual(
    ["202", "2024", "20240", "202402", "2024-", "2024.02", "2024-01"].map(monthInput),
    ["202", "2024", "2024-0", "2024-02", "2024-", "2024-02", "2024-01"]
  );
});

test("pristine templates show an independent, read-only example with the chosen outline", () => {
  for (const kind of ["career", "graduate"]) {
    const content = blankResume(kind);
    const starting = structuredClone(content);
    const preview = emptyPaperExample(content);
    assert.equal(hasVisibleResumeContent(content), false);
    assert.equal(preview.sections[0].type, kind === "graduate" ? "education" : "work");
    assert.deepEqual(
      preview.sections.map((s) => s.id),
      content.sections.filter((s) => s.visible).map((s) => s.id)
    );
    assert.ok(preview.basics.full_name);
    const rearranged = structuredClone(content);
    rearranged.sections[0].visible = false;
    rearranged.sections.reverse();
    const reordered = emptyPaperExample(rearranged);
    assert.equal(reordered.basics.full_name, preview.basics.full_name);
    assert.deepEqual(
      reordered.sections.map((s) => s.id),
      rearranged.sections.filter((s) => s.visible).map((s) => s.id)
    );
    assert.deepEqual(content, starting);
    assert.equal(proofread(content)[0].blocking, true);
    content.basics.email = "test@example.org";
    assert.equal(emptyPaperExample(content), undefined);
    assert.equal(nextPaperAction(content).target.field, "full_name");
    content.basics.email = "";
    content.basics.full_name = "林杉";
    assert.equal(nextPaperAction(content).target.field, "phone");
    content.basics.phone = "000";
    assert.equal(nextPaperAction(content).target.sectionId, content.sections[0].id);
    content.sections[0].visible = false;
    assert.equal(nextPaperAction(content).target.sectionId, content.sections[1].id);
  }
});

test("hiding every filled value never replaces the document with a fictional resume", () => {
  const content = blankResume();
  content.basics.visible_optional_fields = [];
  content.basics.github = "https://example.org";
  assert.equal(emptyPaperExample(content), undefined);
  content.basics.github = "";
  const section = content.sections[0];
  section.visible = false;
  section.items = [{ ...blankItem("original"), title: "隐藏的原稿" }];
  assert.equal(hasVisibleResumeContent(content), false);
  assert.equal(emptyPaperExample(content), undefined);
  assert.equal(nextPaperAction(content).target.sectionId, "basics");
});

test("a trial can preview dates and location before it is valid to save or export", () => {
  const content = createEmptyResumeContent();
  const section = content.sections[0];
  const target = { sectionId: section.id, itemId: "trial" };
  const blank = addToContent(content, { section, item: blankItem("trial"), createSection: false });
  assert.equal(previewSelection(blank, target, true), undefined);
  for (const detail of [
    { start_month: "2023-07" },
    { end_month: "2025-08" },
    { is_current: true },
    { location: "广州" },
    { link: "https://example.org" },
  ]) {
    const item = { ...blankItem("trial"), ...detail };
    const addition = { section, item, createSection: false };
    const paper = addToContent(content, addition);
    assert.deepEqual(previewSelection(paper, target, true), { ...target, trial: true });
    assert.equal(previewSelection(paper, target, false), undefined);
    assert.equal(canAdd(addition), false);
    assert.equal(hasVisibleResumeContent(addToContent(content, addition)), false);
  }
});

test("month entry accepts common Chinese shorthand without accepting invalid dates", () => {
  for (const value of [
    "2023.7",
    "2023/7",
    "2023-7",
    "202307",
    "20237",
    "2023年7月",
    " ２０２３年０７月 ",
  ]) {
    assert.equal(normalizeMonth(value), "2023-07");
  }
  for (const value of ["2023-0", "2023-00", "202313", "2023年13月", "2023", "2023-11-04"]) {
    assert.equal(
      dateIssue({ ...blankItem("test"), start_month: normalizeMonth(value) })?.field,
      "start_month"
    );
  }
  assert.equal(normalizeMonth(""), "");
  assert.equal(monthInput("20231"), "2023-1");
  assert.equal(normalizeMonth("2023-12"), "2023-12");
});

test("next chapter follows IDs and only visits visible chapters in document order", () => {
  const doc = createEmptyResumeContent();
  const [work, projects, education] = doc.sections;
  const content = {
    ...doc,
    sections: [{ ...projects, visible: false }, education, { ...work, title: education.title }],
  };
  assert.equal(nextSection(content, "basics").id, education.id);
  assert.equal(nextSection(content, education.id).id, work.id);
  assert.equal(nextSection(content, work.id), undefined);
  assert.equal(nextSection({ ...content, sections: [] }, "basics"), undefined);
});

test("download names are independent of the stored title, private contacts and selected format", () => {
  const doc = { title: "未命名简历", content: createEmptyResumeContent() };
  Object.assign(doc.content.basics, { phone: "13800000027", email: "shenhe@example.com" });
  assert.equal(suggestedDownloadName(doc), "个人简历");
  Object.assign(doc.content.basics, { full_name: " 沈禾 ", target_role: "产品经理" });
  assert.equal(suggestedDownloadName(doc), "沈禾-产品经理");
  assert.equal(doc.title, "未命名简历");
  assert.equal(suggestedDownloadName({ ...doc, title: " 已有稿名 " }), "已有稿名");
  assert.equal(downloadStem("  应聘/产品:一组.PDF.docx  "), "应聘_产品_一组");
  assert.equal(downloadStem("..."), "");
  assert.equal(downloadStem("  .zip "), "");
  assert.ok(Buffer.byteLength(downloadStem("简历📄".repeat(100))) <= 230);
});

test("preview and export leave out empty and hidden fields, including custom contacts", () => {
  const empty = createEmptyResumeContent();
  const basics = {
    ...empty.basics,
    visible_optional_fields: ["wechat"],
    github: "hidden.example",
    custom_fields: [
      { id: "one", label: "备用联系方式", value: "", visible: true },
      { id: "two", label: "内部备注", value: "private", visible: false },
    ],
  };
  assert.equal(getBasicHeader(basics).hasContent, false);
  assert.equal(hasVisibleResumeContent({ ...empty, basics }), false);
  assert.deepEqual(getBasicHeader(basics).rows, [[], [], []]);
  const filled = getBasicHeader({ ...basics, email: "test@example.org" });
  assert.deepEqual(
    filled.rows.flat().map(({ kind, text }) => [kind, text]),
    [["email", "test@example.org"]]
  );
  assert.equal(filled.hasContent, true);
});

test("work fields respect cleared departments and keep unstructured roles intact", () => {
  assert.deepEqual(workFields({ subtitle: "平台部 前端工程师" }), {
    department: "平台部",
    subtitle: "前端工程师",
  });
  for (const subtitle of ["Senior Product Designer", "高级 产品经理", "平台部负责人"]) {
    assert.deepEqual(workFields({ subtitle }), { department: "", subtitle });
  }
  const cleared = { department: "", subtitle: "平台部 前端工程师" };
  assert.deepEqual(workFields(cleared), cleared);
});

test("claim refresh accepts missing and null overrides in either direction without hiding edits", () => {
  const draft = { title: "应聘", template_id: "classic-single", content: sample() };
  draft.content.style_overrides = {};
  const remote = structuredClone(draft);
  remote.content.style_overrides = {
    spacing: null,
    font_family: null,
    line_height: null,
    accent_color: null,
    font_size_pt: null,
  };
  assert.equal(sameEdition(draft, remote), true);
  assert.equal(sameEdition(remote, draft), true);
  remote.content.style_overrides.spacing = "compact";
  assert.equal(sameEdition(draft, remote), false);
  remote.content.style_overrides = {};
  delete draft.content.sections[0].items[0].department;
  remote.content.sections[0].items[0].department = "";
  assert.equal(sameEdition(draft, remote), false);
});
