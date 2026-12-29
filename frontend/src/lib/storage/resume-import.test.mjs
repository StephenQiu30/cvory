import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

// Native Node tests resolve the same library aliases as the Next.js bundle.
const hook = registerHooks({
  resolve(specifier, context, next) {
    const source = specifier.startsWith("@/lib/")
      ? new URL("../" + specifier.slice(6) + ".ts", import.meta.url).href
      : specifier;
    return next(source, context);
  },
});
const { parseImportedResume, summarizeResumeContent, reviewImportedResume } =
  await import("./resume-import.ts");
hook.deregister();

test("Word and PDF contact rows keep trailing details after the email", () => {
  for (const format of ["docx", "pdf"]) {
    const gap = format === "docx" ? "  " : " ";
    const text = [
      "林叙白",
      ["138-0000-0192", "lin@example.com", "男", "25岁", "本科", "3年"].join(gap),
      "github.com/example",
      "工作经历",
      "示例公司 | 开发工程师 | 2023-03 – 至今",
      "参与系统研发。",
    ].join("\n");
    const parsed = parseImportedResume(text, format);
    const { basics, sections } = parsed;
    assert.deepEqual(
      [basics.full_name, basics.phone, basics.email],
      ["林叙白", "138-0000-0192", "lin@example.com"]
    );
    assert.ok(basics.visible_optional_fields?.includes("github"));
    assert.match(JSON.stringify(sections), /25岁/);
    const job = sections.find((s) => s.type === "work")?.items[0];
    assert.equal(job?.title, "示例公司");
    assert.equal(job?.start_month, "2023-03");
    assert.equal(job?.is_current, true);
    const summary = summarizeResumeContent(parsed);
    assert.equal(summary.fullName, "林叙白");
    assert.ok(summary.contactCount >= 3);
    assert.equal(summary.sectionCount, 2);
    assert.equal(summary.itemCount, 2);
  }
});

test("Markdown preserves unknown sections, lists and literal HTML through the rich-text limit", () => {
  const body = "材料与设计".repeat(6000);
  const { sections } = parseImportedResume(
    ["# 林叙白", "## 技能", "- **排版**", "- HTML <标签>", "## 展览", "### 春季展", body].join(
      "\n"
    ),
    "md"
  );
  assert.equal(
    sections[0].rich_text_html,
    "<ul><li><p><strong>排版</strong></p></li><li><p>HTML &lt;标签&gt;</p></li></ul>"
  );
  assert.equal(sections[1].type, "custom");
  assert.equal(sections[1].title, "展览");
  assert.equal(sections[1].items[0].title, "春季展");
  assert.ok(sections[1].items.every((item) => item.content_html.length <= 20_000));
  assert.equal(
    sections[1].items.map((item) => item.content_html.replace(/<\/?p>/g, "")).join(""),
    body
  );
});

test("unassigned lines survive preview, editing and choosing a destination exactly once", () => {
  const text = ["# 周亦可", "需要核对的材料", "## 专业技能", "- 用户调研"].join("\n");
  const scan = reviewImportedResume(text, "md");
  assert.equal(scan.pending, "需要核对的材料");
  assert.equal(scan.destinations.length, 1);
  const merged = reviewImportedResume(text, "md", {
    target: scan.destinations[0].id,
    text: "整理后的材料",
  });
  assert.equal(merged.content.sections.length, 1);
  const html = merged.content.sections[0].rich_text_html;
  assert.equal(html.split("整理后的材料").length, 2);
  assert.ok(!html.includes("需要核对的材料"));
  const separate = reviewImportedResume(text, "md", { target: "", text: scan.pending });
  assert.deepEqual(
    separate.content.sections.map((s) => s.title),
    ["补充信息", "专业技能"]
  );
});

test("a Markdown CV keeps contact links, role, two employers and school dates editable", () => {
  const result = reviewImportedResume(
    [
      "# 陈映秋 · 产品设计师",
      "- **邮箱**：[yingqiu@example.org](mailto:yingqiu@example.org) | 电话：138 0000 0001",
      "- [GitHub](https://github.com/example) | 微信号：sample-design | 期望城市：杭州",
      "---",
      "## 工作经历",
      "### **示例研究所** | 高级设计师 | 2024.7 - 至今",
      "- **调研**了 9 种流程。",
      "### [演示设计](https://example.org/work) | 设计师 | 2022年3月—2024年06月",
      "- 改进 3 个交互原型。",
      "## 教育背景",
      "| 学校 | 专业 | 在校时间 |",
      "| :--- | --- | ---: |",
      "| 演示大学 | 视觉设计 · 本科 | 2018/9 ~ 2022/02 |",
    ].join("\n"),
    "md"
  );
  const { basics, sections } = result.content;
  assert.equal(result.pending, "");
  assert.equal(basics.full_name, "陈映秋");
  assert.equal(basics.target_role, "产品设计师");
  assert.equal(basics.email, "yingqiu@example.org");
  assert.equal(basics.github, "https://github.com/example");
  assert.equal(basics.wechat, "sample-design");
  assert.equal(basics.expected_city, "杭州");
  const [work, school] = sections;
  assert.equal(work.items.length, 2);
  assert.equal(work.items[0].title, "示例研究所");
  assert.equal(work.items[0].subtitle, "高级设计师");
  assert.equal(work.items[0].start_month, "2024-07");
  assert.equal(work.items[0].is_current, true);
  assert.match(work.items[0].content_html, /<strong>调研<\/strong>/);
  assert.equal(work.items[1].title, "演示设计");
  assert.equal(work.items[1].link, "https://example.org/work");
  assert.equal(work.items[1].end_month, "2024-06");
  assert.equal(school.items.length, 1);
  assert.equal(school.items[0].title, "演示大学");
  assert.equal(school.items[0].subtitle, "视觉设计 · 本科");
  assert.equal(school.items[0].start_month, "2018-09");
});

test("Word table cells and consecutive month ranges preserve each row and its body", () => {
  const result = reviewImportedResume(
    [
      "个人简历",
      "姓名",
      "肖以安",
      "电话",
      "138 0000 0002",
      "邮箱",
      "test@example.org",
      "求职岗位",
      "产品经理",
      "工作经历",
      "演示工作室",
      "产品经理",
      "2024-02 至今",
      "交付了第一个版本。",
      "示例科技",
      "助理",
      "2022-07 - 2024-01",
      "整理用户需求与反馈。",
      "专业技能",
      "• 原型设计",
    ].join("\n"),
    "docx"
  );
  assert.equal(result.pending, "");
  assert.equal(result.content.basics.full_name, "肖以安");
  assert.equal(result.content.basics.target_role, "产品经理");
  assert.equal(result.content.basics.email, "test@example.org");
  const [work, skills] = result.content.sections;
  assert.deepEqual(
    work.items.map((i) => [i.title, i.subtitle, i.start_month, i.end_month, i.is_current]),
    [
      ["演示工作室", "产品经理", "2024-02", "", true],
      ["示例科技", "助理", "2022-07", "2024-01", false],
    ]
  );
  assert.equal(work.items[0].content_html, "<p>交付了第一个版本。</p>");
  assert.match(skills.rich_text_html, /<li><p>原型设计/);
});

test("untrusted input is bounded and ordinary content survives a malformed CV", () => {
  assert.throws(() => reviewImportedResume("样".repeat(100001), "txt"), /10 万/);
  assert.throws(() => reviewImportedResume("ABC\0DEF", "txt"), /编码/);
  const result = reviewImportedResume(
    "# 周亦可\n未分类的原文\n## 项目经历\n### [例子](javascript:alert)\n- 数据 <script>hi</script>",
    "md"
  );
  assert.equal(result.pending, "未分类的原文");
  assert.equal(result.content.sections[1].items[0].link, "");
  assert.match(result.content.sections[1].items[0].content_html, /&lt;script&gt;/);
});

test("reopening an exported Word keeps role, city, position, degree and link out of the body", () => {
  const result = reviewImportedResume(
    [
      "方梨",
      "138 0000 0025   fang@example.org",
      "交互设计师   杭州",
      "工作经历",
      "\t示例设计\t2024-07 – 至今",
      "交互设计师",
      "https://example.org/job",
      "• 测试了 6 个流程。",
      "教育背景",
      "\t示例大学\t2018-09 – 2022-06",
      "工业设计 · 本科",
    ].join("\n"),
    "docx"
  );
  const { basics, sections } = result.content;
  assert.equal(result.pending, "");
  assert.equal(basics.target_role, "交互设计师");
  assert.equal(basics.expected_city, "杭州");
  const job = sections[0].items[0];
  assert.equal(job.subtitle, "交互设计师");
  assert.equal(job.link, "https://example.org/job");
  assert.equal(job.content_html, "<ul><li><p>测试了 6 个流程。</p></li></ul>");
  assert.equal(sections[1].items[0].subtitle, "工业设计 · 本科");
  assert.equal(sections[1].items[0].content_html, "");
});

test("Word headings keep dates, company, role and location editable across template layouts", () => {
  const headings = [
    "**2024-07 – 至今**\t**示例科技  设计师**  杭州",
    "**示例科技  设计师**  杭州\t2024-07 – 至今",
    "**示例科技**  杭州\t2024-07 – 至今\n**设计师**",
    "**示例科技**\t2024-07 – 至今\n**设计师**  杭州",
    "**示例科技**\t杭州\n**设计师**\t2024-07 – 至今",
  ];
  for (const heading of headings) {
    const result = reviewImportedResume(
      [
        "**方梨**",
        "138 0000 0025  •  fang@example.org",
        "[ fang.example.org](https://fang.example.org/)  |  杭州",
        "**工作经历**",
        heading,
        "• 完成了 **三轮** 访谈。",
        "**示例网络**\t宁波",
        "**产品经理**\t2020-01 – 2024-06",
        "**教育经历**",
        "**示例大学  工业设计 · 本科**  杭州\t2015-09 – 2019-06",
      ].join("\n"),
      "docx-markdown"
    );
    assert.equal(result.pending, "", heading);
    const { basics, sections } = result.content;
    assert.equal(basics.phone, "138 0000 0025");
    assert.equal(basics.website, "https://fang.example.org/");
    assert.equal(basics.location, "杭州");
    assert.deepEqual(
      sections.flatMap((section) =>
        section.items.map((i) => [
          i.title,
          i.subtitle,
          i.location,
          i.start_month,
          i.end_month,
          i.is_current,
        ])
      ),
      [
        ["示例科技", "设计师", "杭州", "2024-07", "", true],
        ["示例网络", "产品经理", "宁波", "2020-01", "2024-06", false],
        ["示例大学", "工业设计 · 本科", "杭州", "2015-09", "2019-06", false],
      ],
      heading
    );
    assert.match(sections[0].items[0].content_html, /<strong>三轮<\/strong>/);
  }
});

test("Word leaves uncertain column breaks in the original text", () => {
  const { content } = reviewImportedResume(
    "工作经历\n**示例科技  项目甲  项目乙**\t2020-01 – 至今\n• 负责运营  方向待定",
    "docx-markdown"
  );
  const job = content.sections[0].items[0];
  assert.equal(job.title, "示例科技  项目甲  项目乙");
  assert.equal(job.location, "");
  assert.match(job.content_html, /负责运营  方向待定/);
});

test("internships and campus activities remain separate on graduate resumes", () => {
  const { content } = reviewImportedResume(
    [
      "**实习经历**",
      "**示例科技  产品设计实习生**  杭州\t2025-03 – 2025-06",
      "**校园经历**",
      "**设计协会**\t2023-09 – 2024-06",
      "**工作坊策划**",
      "• 组织设计评图。",
    ].join("\n"),
    "docx-markdown"
  );
  const [job, club] = content.sections;
  assert.equal(job.type, "work");
  assert.equal(job.items[0].subtitle, "产品设计实习生");
  assert.equal(club.type, "campus");
  assert.equal(club.items[0].subtitle, "工作坊策划");
  assert.match(club.items[0].content_html, /组织设计评图/);
});

test("a separated job line beside contacts and labelled Markdown links stay editable", () => {
  const parsed = reviewImportedResume(
    [
      "# 池念",
      "chi@example.org | 交互设计师 | 杭州",
      "个人网站：[我的作品](https://example.org/design)",
      "GitHub：[示例项目](https://github.com/example)",
      "## 教育经历",
      "示例大学 | 设计学 | 2018-09 至 2022-06",
    ].join("\n"),
    "md"
  );
  assert.equal(parsed.pending, "");
  const { basics } = parsed.content;
  assert.equal(basics.target_role, "交互设计师");
  assert.equal(basics.expected_city, "杭州");
  assert.equal(basics.website, "https://example.org/design");
  assert.equal(basics.github, "https://github.com/example");
  assert.throws(
    () =>
      reviewImportedResume("待核对原文", "txt", { text: "文".repeat(100001), target: "separate" }),
    /10 万/
  );
});

test("work headings keep department, role and city separate", () => {
  for (const [format, heading] of [
    ["docx-markdown", "**示例科技  产品中心  设计师  杭州**\t2024-07 – 至今"],
    ["md", "### 示例科技 | 产品中心 | 设计师 | 杭州 | 2024-07 – 至今"],
    ["md", "### 示例科技 | 设计师 | 2024-07 – 至今 | 部门：产品中心"],
  ]) {
    const job = parseImportedResume("## 工作经历\n" + heading + "\n- 设计页面", format).sections[0]
      .items[0];
    assert.deepEqual(
      [job.title, job.department, job.subtitle, job.location],
      ["示例科技", "产品中心", "设计师", heading.includes("杭州") ? "杭州" : ""],
      heading
    );
  }
});
