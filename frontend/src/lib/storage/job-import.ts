import {
  compareListing,
  monthlySalary,
  normalize,
  postingFields,
  unsafeListingText,
} from "./job-rules";
import type { JobFilters, Listing } from "./job-rules";

export const columns = {
  ref: "岗位编号",
  company: "公司",
  team: "团队",
  role: "职位",
  city: "工作地",
  salary: "月薪",
  jd: "职责摘要",
  source: "来源",
  observed: "观察时间",
  ...postingFields,
};
export const template = Object.values(columns).join("\t");
export type Column = keyof typeof columns;
export type Mapping = Array<Column | "ignore">;
export interface JobRow extends Required<Listing> {
  browser?: boolean;
  source: string;
  ref: string;
  observed: string;
  line: number;
}
export interface Candidate extends Required<Listing> {
  key: string;
  sources: JobRow[];
  concerns: string[];
}
interface RawRow {
  line: number;
  cells: string[];
  error?: string;
}
const aliases: Record<Column, string[]> = {
  ref: ["编号", "岗位id", "职位id", "id", "职位编号", "ref", "jobid"],
  company: ["公司名称", "企业", "company"],
  team: ["部门", "业务线", "team"],
  role: ["职位名称", "岗位", "岗位名称", "标题", "role", "title"],
  city: ["城市", "地点", "工作城市", "工作地点", "city"],
  salary: ["薪资范围", "薪酬", "薪资", "工资", "salary"],
  jd: ["岗位描述", "职责", "职责描述", "职位描述", "岗位职责", "jd", "描述", "description"],
  source: ["渠道", "source"],
  observed: ["日期", "采集时间", "更新时间", "observed"],
  experience: ["年限", "工作年限", "工作经验", "经验", "experience"],
  education: ["学历", "教育背景", "education"],
  industry: ["行业类别", "行业", "industry"],
  size: ["规模", "人数", "size"],
  funding: ["融资", "轮次", "funding"],
  activity: ["活跃度", "活跃时间", "activity"],
  contact_status: ["是否沟通", "联系状态", "contact_status"],
};
const keys = Object.keys(columns) as Column[];
/** Keep only mapped, accepted text when reopening the editor. Discard skipped rows and ignored columns. */
export function editableRows(rows: JobRow[]): string {
  function cell(value: string) {
    return /["\n\t]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
  }
  return [template, ...rows.map((row) => keys.map((k) => cell(row[k])).join("\t"))].join("\n");
}
const listingKeys = [
  "company",
  "team",
  "role",
  "city",
  "salary",
  "jd",
  ...(Object.keys(postingFields) as (keyof typeof postingFields)[]),
] as const;
function guess(name: string): Column | "ignore" {
  const n = normalize(name).replace(/\s+/g, "");
  return keys.find((k) => columns[k] === n || aliases[k].includes(n)) ?? "ignore";
}

/** Read copied spreadsheet cells, including escaped quotes and multiline descriptions. */
export function readSheet(input: string) {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = text.split("\n", 1)[0];
  const separator = first.includes("\t") ? "\t" : first.includes("|") ? "|" : ",";
  const lines: RawRow[] = [];
  let line = 1,
    start = 1,
    cell = "",
    quoted = false,
    closed = false,
    error = "";
  let cells: string[] = [];
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? "\n";
    if (quoted && char === '"') {
      if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
      continue;
    }
    if (quoted && i < text.length) {
      cell += char;
      if (char === "\n") line++;
      continue;
    }
    if (char === separator || char === "\n") {
      cells.push(cell.trim());
      cell = "";
      closed = false;
      if (char === "\n") {
        if (cells.some(Boolean) || quoted)
          lines.push({ line: start, cells, error: quoted ? "引号未闭合" : error });
        cells = [];
        error = "";
        start = ++line;
      }
    } else if (char === '"' && !cell && !closed) {
      quoted = true;
    } else if (closed && char.trim()) {
      error = "引号后的分隔符有误";
    } else {
      cell += char;
    }
  }
  const tooWide = (lines[0]?.cells.length ?? 0) > 64;
  const headings = tooWide ? [] : (lines[0]?.cells ?? []);
  const guessed = headings.map(guess);
  const header = guessed.some((k) => k !== "ignore");
  const mapping: Mapping = header ? guessed : headings.map((_, pos) => keys[pos] ?? "ignore");
  return { lines, header, mapping, headings, tooWide };
}

export function previewRows(
  sheet: ReturnType<typeof readSheet>,
  mapping: Mapping,
  header: boolean,
  skip: Set<number>
) {
  const rows: JobRow[] = [];
  const errors: { line: number; error: string }[] = [];
  const used = mapping.filter((k) => k !== "ignore");
  let issue = "";
  if (sheet.tooWide) issue = "列数过多，请仅保留岗位相关字段（最多 64 列）。";
  else if (new Set(used).size !== used.length) issue = "同一字段只能映射一列，请更改重复的列。";
  else if (!used.includes("role") && !used.includes("jd")) issue = "请选择职位或职责摘要所在列。";
  const lines = sheet.lines.slice(header ? 1 : 0);
  for (const { line, cells, error } of lines) {
    const values: JobRow = {
      ref: "",
      company: "",
      team: "",
      role: "",
      city: "",
      salary: "",
      jd: "",
      source: "",
      observed: "",
      experience: "",
      education: "",
      industry: "",
      size: "",
      funding: "",
      activity: "",
      contact_status: "",
      line,
    };
    let reason = error;
    if (cells.length !== mapping.length)
      reason ||= "需 " + mapping.length + " 列，实际 " + cells.length + " 列";
    mapping.forEach((key, i) => {
      if (key === "ignore") return;
      const cell = cells[i] ?? "";
      if (unsafeListingText(cell)) {
        reason ||= columns[key] + "含链接或登录信息，请仅提供岗位文字";
      }
      if (key !== "jd" && cell.length > 120) reason ||= columns[key] + "超过 120 字";
      values[key] = cell;
    });
    if (!values.role && !values.jd) reason ||= "职位和职责摘要都为空";
    const pay = monthlySalary(values.salary);
    if (pay && (!pay.min || pay.min > pay.max)) reason ||= "月薪区间有误，请核对上下限";
    if (reason) errors.push({ line, error: reason });
    if (skip.has(line) || reason) continue;
    values.source ||= "自备表格";
    rows.push(values);
  }
  return {
    rows,
    errors,
    issue,
    ready: !issue && rows.length > 0 && errors.every((e) => skip.has(e.line)),
  };
}

export function groupRows(rows: JobRow[]): Candidate[] {
  const refs = new Map<string, Candidate[]>();
  const hints = new Map<string, Candidate[]>();
  const items: Candidate[] = [];
  for (const row of rows) {
    // A pasted ID is opaque and scoped to this source. It is never a platform credential.
    const identity = JSON.stringify([!!row.browser, row.source, row.ref]);
    const existing = refs.get(identity) ?? [];
    if (
      row.ref &&
      existing.length === 1 &&
      listingKeys.every(
        (k) => !existing[0][k] || !row[k] || normalize(existing[0][k]) === normalize(row[k])
      )
    ) {
      const target = existing[0];
      for (const k of listingKeys) target[k] ||= row[k];
      target.sources.push(row);
      continue;
    }
    const item: Candidate = { ...row, key: String(row.line), sources: [row], concerns: [] };
    items.push(item);
    if (row.ref) {
      existing.push(item);
      refs.set(identity, existing);
    } else if (row.company && row.role) {
      const key = JSON.stringify(
        [row.source, row.company, row.team, row.role, row.city].map(normalize)
      );
      const group = hints.get(key) ?? [];
      group.push(item);
      hints.set(key, group);
    }
  }
  for (const group of refs.values()) {
    if (group.length > 1)
      for (const item of group) item.concerns.push("同一编号的内容冲突，请对照来源行");
  }
  for (const group of hints.values()) {
    if (group.length > 1) for (const item of group) item.concerns.push("缺少可靠编号，疑似重复");
  }
  return items;
}

export function ranked(items: Candidate[], filters: JobFilters) {
  const order = { priority: 0, check: 1, excluded: 2 };
  return items
    .map((item) => ({ item, ...compareListing(item, filters, item.concerns) }))
    .sort((a, b) => order[a.group] - order[b.group] || b.score - a.score);
}
