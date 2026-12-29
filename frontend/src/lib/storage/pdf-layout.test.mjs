import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const hook = registerHooks({
  resolve(name, context, next) {
    if (name.startsWith("@/lib/"))
      return next(new URL("../" + name.slice(6) + ".ts", import.meta.url).href, context);
    if (name === "./authoring" || name === "./resume-import") return next(name + ".ts", context);
    return next(name, context);
  },
});
const { pdfLines, skiaBoldSubsets, structuredPdf } = await import("./pdf-layout.ts");
hook.deregister();

test("Skia Type 3 fonts can share a family name without sharing the printed weight", () => {
  const metadata = [
    "/FontWeight 700",
    "/FontName /AAAAAA+NotoSansSC-Thin",
    "/FontWeight 400",
    "/FontName /BAAAAA+NotoSansSC-Thin",
    "/FontWeight 700",
    "endobj",
    "/FontName /CAAAAA+NotoSansSC-Thin",
    "",
  ].join("\n");
  const bytes = new TextEncoder();
  const skia = bytes.encode("/Producer (Skia/PDF m159)\n" + metadata);
  assert.deepEqual([...skiaBoldSubsets(skia)], ["AAAAAA+NotoSansSC-Thin"]);
  assert.equal(skiaBoldSubsets(bytes.encode(metadata)).size, 0);
});

function run(text, top, x, options = {}) {
  return { text, top, x, size: 12, width: text.length * 12, bold: false, ...options };
}
const header = [
  run("林沐", 25, 20, { size: 18, bold: true }),
  run("13900000123", 52, 20, { width: 78 }),
  run("lin@example.org", 52, 124, { width: 102 }),
  run("在职", 75, 20),
  run("产品设计师", 75, 80),
  run("苏州", 75, 200),
];
const work = [
  run("工作经历", 105, 20, { size: 15, bold: true }),
  run("云上设计", 133, 20, { bold: true }),
  run("2022.7 — 至今", 133, 444),
  run("体验组 交互设计师 苏州", 152, 20),
];

test("PDF columns, month ranges and typography stay independently editable", () => {
  const doc = structuredPdf(
    pdfLines(
      [
        ...header,
        ...work,
        run("体验改版", 173, 20, { bold: true, block: "P1" }),
        run("梳理注册表单，", 194, 20, { block: "P1" }),
        run("减少两次必填操作。", 215, 20, { block: "P1" }),
        run("教育经历", 249, 20, { size: 15, bold: true }),
        run("示例大学", 277, 20, { bold: true }),
        run("工业设计", 277, 100),
        run("本科", 277, 182),
        run("2018-09 ~ 2022-06", 277, 445),
      ],
      1
    )
  );
  assert.equal(doc.basics.full_name, "林沐");
  assert.equal(doc.basics.email, "lin@example.org");
  assert.equal(doc.basics.target_role, "产品设计师");
  assert.equal(doc.basics.expected_city, "苏州");
  assert.deepEqual(
    doc.sections.map((s) => s.type),
    ["work", "education"]
  );
  const [w, e] = doc.sections.map((s) => s.items[0]);
  assert.equal(w.title, "云上设计");
  assert.equal(w.department, "体验组");
  assert.equal(w.subtitle, "交互设计师");
  assert.equal(w.location, "苏州");
  assert.equal(w.start_month, "2022-07");
  assert(w.is_current);
  assert.equal(
    w.content_html,
    "<p><strong>体验改版</strong></p><p>梳理注册表单，减少两次必填操作。</p>"
  );
  assert.equal(e.subtitle, "工业设计 本科");
  assert.equal(e.end_month, "2022-06");
  assert.deepEqual(doc.style_overrides, {
    font_size_pt: 12,
    line_height: 1.75,
    spacing: "compact",
  });
});

test("a 12 pt PDF with 22.3 pt leading keeps its airy line spacing on import", () => {
  const body = Array.from({ length: 9 }, (_, index) =>
    run("负责移动端注册与投递流程的可用性测试和优化。", 175 + index * 22.3, 20, {
      block: "paragraph",
    })
  );
  const doc = structuredPdf(pdfLines([...header, ...work, ...body], 1));
  assert.deepEqual(doc.style_overrides, {
    font_size_pt: 12,
    line_height: 1.85,
    spacing: "compact",
  });
});

test("a wrapped bullet continues on the next page, without losing emphasis or rendering imported markup", () => {
  const first = pdfLines(
    [
      ...header,
      ...work,
      run("覆盖", 790, 38, { block: "LI-1" }),
      run("30%", 790, 62, { block: "LI-1", bold: true }),
      run("的注册用户，", 811, 38, { block: "LI-1" }),
    ],
    1
  );
  const second = pdfLines(
    [
      run("保留<示例>。", 24, 38, { block: "LI-2" }),
      run("开展 A/B 测试。", 45, 38, { block: "LI-3" }),
      run("专业技能", 78, 20, { bold: true }),
      run("• HTML & CSS", 108, 20),
    ],
    2
  );
  const [job, skills] = structuredPdf([...first, ...second]).sections;
  assert.equal(
    job.items[0].content_html,
    "<ul><li><p>覆盖<strong>30%</strong>的注册用户，保留&lt;示例&gt;。</p></li><li><p>开展 A/B 测试。</p></li></ul>"
  );
  assert.equal(skills.rich_text_html, "<ul><li><p>HTML &amp; CSS</p></li></ul>");
});

test("unlabelled role, city, degree and untagged vector lists stay editable", () => {
  const doc = structuredPdf(
    pdfLines(
      [
        ...header.slice(0, 3),
        run("产品经理", 75, 20),
        run("苏州", 75, 110),
        ...work,
        run("分析用户反馈，", 180, 35),
        run("缩短操作路径。", 201, 35),
        run("减少两次输入。", 224, 35),
        run("教育经历", 249, 20, { bold: true }),
        run("示例大学", 277, 20, { bold: true }),
        run("2017-09 – 2021-06", 277, 380),
        run("工业设计 · 本科", 299, 20),
        run("上海", 299, 168),
        run("参与设计实践。", 320, 20),
      ],
      1,
      [
        { x: 23, y: 220 },
        { x: 380, y: 198 },
        { x: 23, y: 176 },
      ]
    )
  );
  assert.equal(doc.basics.job_status, "");
  assert.equal(doc.basics.target_role, "产品经理");
  assert.equal(doc.basics.expected_city, "苏州");
  const [job, school] = doc.sections.map((s) => s.items[0]);
  assert.equal(
    job.content_html,
    "<ul><li><p>分析用户反馈，缩短操作路径。</p></li><li><p>减少两次输入。</p></li></ul>"
  );
  assert.equal(school.subtitle, "工业设计 · 本科");
  assert.equal(school.location, "上海");
  assert.equal(school.content_html, "<p>参与设计实践。</p>");
});

test("a PDF with side headings keeps the first row, contact links and role separate", () => {
  const doc = structuredPdf(
    pdfLines(
      [
        header[0],
        run("13900000123 • lin@example.org", 52, 20),
        run("lin.example.org", 75, 20, { width: 110, href: "https://lin.example.org/" }),
        run("杭州", 75, 155),
        run("个人简介", 102, 20, { bold: true }),
        run("负责交互设计。", 102, 120),
        run("工作经历", 134, 20, { bold: true }),
        run("示例公司", 134, 120, { bold: true }),
        run("2022-04 – 至今", 134, 420),
        run("设计师", 153, 120, { bold: true }),
        run("上海", 153, 190),
        run("改版上线。", 177, 120),
      ],
      1
    )
  );
  assert.equal(doc.basics.website, "https://lin.example.org/");
  assert.equal(doc.basics.location, "杭州");
  assert.equal(doc.sections[0].rich_text_html, "<p>负责交互设计。</p>");
  const [job] = doc.sections[1].items;
  assert.equal(job.title, "示例公司");
  assert.equal(job.subtitle, "设计师");
  assert.equal(job.location, "上海");
  assert.equal(job.content_html, "<p>改版上线。</p>");
});

test("a PDF can align dates with the title or role, before or after the details", () => {
  const city = run("杭州", 133, 300);
  const date = run("2022-04 – 至今", 133, 434);
  const company = run("示例公司", 133, 20, { bold: true });
  const position = run("交互设计师", 133, 155);
  for (const lines of [
    [date, company, city, position],
    [
      { ...date, x: 20, bold: true },
      { ...company, x: 170 },
      { ...position, x: 254 },
      { ...city, x: 360 },
    ],
    [company, city, date, { ...position, top: 152, x: 20 }],
    [company, city, { ...position, top: 152, x: 20 }, { ...date, top: 152 }],
  ]) {
    const doc = structuredPdf(
      pdfLines([...header, run("工 作 经历", 105, 20, { bold: true }), ...lines], 1)
    );
    const [job] = doc.sections[0].items;
    assert.equal(job.title, "示例公司");
    assert.equal(job.subtitle, "交互设计师");
    assert.equal(job.location, "杭州");
    assert.equal(job.start_month, "2022-04");
    assert.equal(job.is_current, true);
  }
});

test("incomplete identities, ambiguous headers and unparseable experience rows need review", () => {
  for (const runs of [
    work,
    [...header, run("尚未分类的个人信息", 90, 20), ...work],
    [
      ...header,
      run("lin.example.org", 90, 20, { href: "https://elsewhere.example.org/" }),
      ...work,
    ],
    [...header, work[0], run("没有起止年月的介绍", 135, 20)],
    [...header, work[0], run("未分类文字", 115, 20), ...work.slice(1)],
    [
      ...header,
      work[0],
      run("测试".repeat(81), 135, 20, { bold: true }),
      run("2022-04 ~ 至今", 135, 2300),
    ],
  ]) {
    assert.equal(structuredPdf(pdfLines(runs, 1)), undefined);
  }
});

test("PDF links align to the marked words, not the rest of the line", () => {
  const href = "https://example.org/work?p=1&q=2";
  const [row] = pdfLines(
    [
      run("查看", 120, 20, { bold: true }),
      run("作", 120, 44, { bold: true, href }),
      run("品", 120, 56, { href }),
      run("与方案", 120, 68, { href: "file:///not-a-link" }),
    ],
    1
  );
  assert.equal(row.text, "查看作品与方案");
  assert.equal(
    row.html,
    '<strong>查看</strong><a href="https://example.org/work?p=1&amp;q=2"><strong>作</strong>品</a>与方案'
  );
});
