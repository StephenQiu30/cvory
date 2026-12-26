import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

// Native Node tests resolve the same contract alias as the Next.js bundle.
const hook = registerHooks({
  resolve(specifier, context, next) {
    const source =
      specifier === "@/lib/contract/contract"
        ? new URL("../contract/contract.ts", import.meta.url).href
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
