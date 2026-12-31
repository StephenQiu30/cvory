import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import {
  compareListing,
  emptyFilters,
  monthlySalary,
  publicQuery,
  threshold,
} from "./job-rules.ts";
import { sample, rules } from "./job-sample.mjs";
const hooks = registerHooks({
  resolve(s, c, next) {
    return next(s === "./job-rules" ? "./job-rules.ts" : s, c);
  },
});
const { editableRows, groupRows, previewRows, ranked, readSheet } = await import("./job-import.ts");
hooks.deregister();
function preview(input, skip = []) {
  const sheet = readSheet(input);
  return previewRows(sheet, sheet.mapping, sheet.header, new Set(skip));
}
const rows = preview(sample).rows;
const original = rows[0];
test("试算按资料分组，底线与屏蔽不进入检索词", () => {
  assert.equal(publicQuery(rules), "后端 服务端 Java Go Golang 杭州 上海");
  const items = groupRows(rows);
  assert.equal(rows.length, 13);
  assert.equal(items.length, 12);
  assert.deepEqual(
    items[0].sources.map((row) => row.line),
    [2, 14]
  );
  const calculate = (minimum) => ranked(items, { ...rules, minimum }).map((r) => r.group);
  const groups = (a, b, c) => [
    ...Array(a).fill("priority"),
    ...Array(b).fill("check"),
    ...Array(c).fill("excluded"),
  ];
  assert.deepEqual(calculate("25"), groups(3, 4, 5));
  assert.deepEqual(calculate("22K"), groups(4, 4, 4));
  assert.deepEqual(calculate("２５Ｋ"), groups(3, 4, 5));
  assert.equal(compareListing(rows[3], { ...rules, minimum: "22" }).group, "priority");
  assert.equal(compareListing(rows[10], { ...rules, minimum: "22" }).group, "check");
  assert.deepEqual(
    ranked(items, rules)
      .slice(0, 3)
      .map((r) => r.item.key),
    ["2", "3", "4"]
  );
});
test("中英文符号和否定表达按语义区分，排除优先于资料缺失", () => {
  for (const [skills, jd, group] of [
    ["Java", "ＪＡＶＡ 开发", "priority"],
    ["Java", "JavaScript", "excluded"],
    ["Go", "Django", "excluded"],
    ["Go", "Golang", "excluded"],
    ["Go、Golang", "Golang", "priority"],
    ["C#", "熟悉 C#", "priority"],
    ["C++", "C 工程师", "excluded"],
    ["C++", "熟悉Ｃ＋＋", "priority"],
    [".NET", "ASP.NET", "priority"],
    ["Java", "无需 Java", "check"],
    ["Java", "Java，无需驻场", "check"],
    ["Java", "Java，非外包，需驻场", "excluded"],
    ["Java", "示例屏蔽公司提供 Java", "priority"],
    ["Java", "外包 Java", "excluded"],
  ]) {
    assert.equal(compareListing({ ...original, jd }, { ...rules, skills }).group, group, jd);
  }
  assert.equal(
    compareListing({ ...original, jd: "", company: rules.blocked }, rules).group,
    "excluded"
  );
  assert.equal(compareListing({ ...original, city: "杭州/上海" }, rules).group, "check");
  assert.equal(compareListing({ ...original, city: "" }, rules).group, "check");
  assert.equal(compareListing(original, emptyFilters).group, "priority");
});
test("薪水单位、额外薪数、无效区间和私有条件", () => {
  assert.deepEqual(monthlySalary("２５-３５Ｋ·１３薪"), { min: 25000, max: 35000, months: 13 });
  assert.deepEqual(monthlySalary("2.5万–3万/月"), { min: 25000, max: 30000 });
  assert.deepEqual(monthlySalary("25,000–35,000元/月"), { min: 25000, max: 35000 });
  for (const value of ["25,5K", "2 5K", "25,00K", ",25K"])
    assert.equal(monthlySalary(value), undefined);
  for (const value of ["年薪30万", "400元/日", "4000", "面议", "30-35K USD", "每小时500元"])
    assert.equal(monthlySalary(value), undefined);
  for (const value of ["-2", "0", "1e4", "25万", "25-30"])
    assert.equal(threshold(value), undefined);
  assert.equal(preview("岗位,月薪\n后端,31-28K").ready, false);
});
test("修改表格时只带入确认过的岗位字段，保留引号、换行和编号", () => {
  const data = preview(
    '岗位编号,职位,描述,其他\n001,后端,"多行\n开发 ""Java""",不留存\n002,测评,登录 token=example,另一个忽略字段',
    [4]
  );
  assert.equal(data.ready, true);
  const saved = editableRows(data.rows);
  assert.doesNotMatch(saved, /不留存|忽略字段|token|example/);
  assert.deepEqual(preview(saved).rows, data.rows);
  assert.equal(preview("职位" + ",其他".repeat(64) + "\n后端").ready, false);
});
test("原始编号按来源去重，冲突、空编号和缺字段不强并", () => {
  const data = preview(
    "编号,公司,团队,职位,月薪,来源\n001,甲,一,后端,,自备\n001,甲,一,后端,25K,自备\n1,甲,一,后端,25K,自备\n001,甲,一,后端,25K,其他\n,甲,一,后端,25K,其他\n,甲,一,后端,25K,其他"
  ).rows;
  const groups = groupRows(data);
  assert.equal(groups.length, 5);
  assert.equal(groups[0].salary, "25K");
  assert.equal(groups[0].sources[0].salary, "");
  assert.equal(groups[0].sources[0].ref, "001");
  assert.equal(groups[4].concerns.length, 1);
  const both = groupRows([original, { ...original, team: "二组", line: 8 }]);
  assert.deepEqual(
    ranked(both, rules).map((r) => r.group),
    ["check", "check"]
  );
});
test("可定位错误、跳过或重新映射，长文留原句，链接不进入列表", () => {
  const tab =
    '岗位,职责\n后端,"Java, Go\n需求 ""A"""\n前端\n后端,https://invalid.example/?token=example\n后端,"未闭合';
  const p = preview(tab);
  assert.deepEqual(
    p.errors.map((x) => x.line),
    [4, 5, 6]
  );
  assert.equal(p.rows[0].jd, 'Java, Go\n需求 "A"');
  assert.equal(p.ready, false);
  assert.equal(preview(tab, [4, 5, 6]).ready, true);
  assert.equal(preview("职位,职位\n甲,乙").ready, false);
  const sheet = readSheet("一,二\n后端,测试");
  assert.equal(previewRows(sheet, ["role", "jd"], true, new Set()).rows[0].jd, "测试");
  assert.equal(preview("岗位,职责\n程序员," + "文".repeat(4001)).rows[0].jd.length, 4001);
});
