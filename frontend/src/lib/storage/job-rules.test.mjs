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

test("经验与学历需有依据，放宽、冲突和缺项不会被偏好盖过", () => {
  const match = {
    ...emptyFilters,
    roles: "Java",
    cities: "上海",
    minimum: "12",
    years: "1",
    degree: "本科",
  };
  const base = {
    ...original,
    role: "Java 开发工程师",
    city: "上海",
    salary: "13-17K",
    jd: "Java 开发",
  };
  const verdict = (job, overrides = {}) =>
    compareListing({ ...base, ...job }, { ...match, ...overrides });
  for (const [jd, expected] of [
    ["1–3 年 Java 经验，本科及以上", "priority"],
    ["经验不限，学历不限", "priority"],
    ["要求 5-10 年经验，硕士", "excluded"],
    ["Java 3 年以上工作经验，本科", "excluded"],
    ["五年以上经验，硕士优先", "check"],
    ["5 年以上经验，优秀者可放宽，本科", "check"],
    ["负责未来 5 年规划，本科", "check"],
    ["本科", "check"],
    ["经验 1 年以上", "check"],
    ["1-3年开发经验，研究生学历", "excluded"],
    ["1–2 年 Java 后端经验（优秀应届可放宽），本科", "priority"],
  ])
    assert.equal(verdict({ jd }).group, expected, jd);
  assert.equal(verdict({ experience: "1-3年", education: "本科" }).group, "priority");
  assert.equal(
    verdict({ experience: "经验不限", education: "本科", jd: "要求5年以上经验" }).group,
    "check"
  );
  assert.equal(
    verdict({ experience: "1-3年", education: "本科", jd: "必须硕士以上" }).group,
    "check"
  );
  assert.equal(verdict({ experience: "1年以内", education: "大专" }).group, "priority");
  assert.equal(
    verdict({ experience: "5-10年", education: "硕士" }, { qualification_mode: "prefer" }).group,
    "priority"
  );
  assert.equal(
    verdict({ experience: "1-3年", education: "本科" }, { qualification_mode: "prefer" }).score,
    2
  );
  assert.equal(publicQuery(match), "Java 上海");
});
test("期望薪资只影响排序，行业、规模、融资、活跃度和历史按各自字段判断", () => {
  const f = {
    ...emptyFilters,
    target_salary: "12-18K",
    minimum: "12",
    industries: "电商、互联网",
    sizes: "100-499人",
    financing: "B轮、C轮",
    active_days: "7",
    skip_contacted: "yes",
  };
  const job = {
    ...original,
    salary: "13-17K",
    industry: "互联网",
    size: "100-499人",
    funding: "B轮",
    activity: "3天前活跃",
    contact_status: "未沟通",
  };
  const match = (overrides) => compareListing({ ...job, ...overrides }, f);
  assert.equal(match({}).group, "priority");
  assert.equal(match({}).score, 1);
  assert.equal(match({ salary: "25-40K" }).group, "priority");
  assert.equal(match({ salary: "25-40K" }).score, 0);
  assert.equal(match({ salary: "10-15K" }).group, "check");
  assert.equal(match({ industry: "金融" }).group, "excluded");
  assert.equal(match({ activity: "活跃时间未知" }).group, "check");
  assert.equal(match({ activity: "30天前活跃" }).group, "excluded");
  assert.equal(match({ funding: "" }).group, "check");
  assert.equal(match({ contact_status: "已投递" }).group, "excluded");
  assert.equal(match({ contact_status: "继续沟通" }).group, "excluded");
  assert.equal(match({ contact_status: "" }).group, "check");
  assert.equal(publicQuery(f), "");
  const data = preview(
    "职位,经验,学历,行业,规模,融资,活跃度,沟通状态\n开发,3-5年,本科,电商,100-499人,C轮,今日活跃,已沟通"
  );
  assert.equal(data.rows[0].experience, "3-5年");
  assert.equal(data.rows[0].contact_status, "已沟通");
  assert.deepEqual(preview(editableRows(data.rows)).rows, data.rows);
});

test("每日筛选预览跳过夏令时缺失分钟，重叠时刻只取第一次并严格早于截止", async () => {
  const { nextOccurrence } = await import("./job-schedule.ts");
  const zone = "America/New_York";
  const next = (start, time, until = "2026-11-10T00:00Z", location = zone) =>
    nextOccurrence(new Date(start), location, time, new Date(until))?.toISOString();
  assert.equal(next("2026-03-08T05:00Z", "02:30"), "2026-03-09T06:30:00.000Z");
  assert.equal(next("2026-11-01T05:30Z", "01:30"), "2026-11-02T06:30:00.000Z");
  assert.equal(next("2026-03-08T05:00Z", "02:30", "2026-03-09T06:30Z"), undefined);
  assert.equal(next("2026-03-08T05:00Z", "24:60"), undefined);
  assert.equal(next("2026-03-08T05:00Z", "09:30", undefined, "bad/zone"), undefined);
});

test("更多条件只参与比较，比较条件时不遗漏单方新增条件", async () => {
  const { filterIssue, filtersEqual, filterSummary } = await import("./job-rules.ts");
  const expanded = {
    ...emptyFilters,
    roles: "Java",
    years: "0",
    degree: "本科",
    target_salary: "13-17k",
    active_days: "3",
  };
  assert.equal(publicQuery(expanded), "Java");
  assert.equal(filterIssue(expanded), "");
  assert.equal(filterSummary(expanded).length, 5);
  assert.equal(filtersEqual(expanded, { ...emptyFilters, roles: "Java" }), false);
  assert.equal(filtersEqual({ ...emptyFilters, roles: "Java" }, expanded), false);
  for (const extra of [
    { years: "-1" },
    { degree: "选填" },
    { target_salary: "20k-12k" },
    { active_days: "0" },
    { skip_contacted: "true" },
    { qualification_mode: "silent" },
  ])
    assert.ok(filterIssue({ ...expanded, ...extra }));
});

test("结构化条件与职责交叉核对，模糊放宽、讲师职责和不完整活跃时间保守处理", () => {
  const rules = { ...emptyFilters, degree: "本科", years: "2" };
  const decide = (more) =>
    compareListing({ ...original, education: "本科", experience: "1-3年", jd: "", ...more }, rules)
      .group;
  assert.equal(decide({ experience: "5年以上", jd: "优秀者经验要求可放宽" }), "check");
  assert.equal(decide({ education: "硕士及以上", jd: "条件优秀可放宽学历" }), "check");
  assert.equal(decide({ jd: "负责博士生教学系统开发，支持本科院校" }), "priority");
  assert.equal(decide({ experience: "5年及以上", jd: "要求5年以上经验" }), "excluded");
  assert.equal(decide({ education: "不限", experience: "无经验要求" }), "priority");
  assert.equal(decide({ experience: "应届", jd: "Java 项目" }), "check");
  assert.equal(
    compareListing({ ...original, activity: "近3天活跃" }, { ...emptyFilters, active_days: "3" })
      .group,
    "priority"
  );
  assert.equal(
    compareListing({ ...original, activity: "48小时前活跃" }, { ...emptyFilters, active_days: "1" })
      .group,
    "excluded"
  );
  assert.equal(
    compareListing({ ...original, activity: "近30天活跃" }, { ...emptyFilters, active_days: "3" })
      .group,
    "check"
  );
});
