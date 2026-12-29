import { DraftError } from "@/lib/storage/draft-error";
import {
  createDefaultSections,
  workFields,
  createEmptyBasics,
  getVisibleOptionalFields,
  hasVisibleResumeContent,
  isRichTextOnlySection,
  type BasicsSection,
  type ResumeContent,
  type ResumeSection,
  type ResumeSectionItem,
  type ResumeSectionType,
} from "@/lib/contract/contract";

const sectionTypes = new Map<string, ResumeSectionType>(
  createDefaultSections().map((section) => [section.title, section.type])
);
const aliases: Partial<Record<ResumeSectionType, string[]>> = {
  education: ["教育背景", "学历背景", "education"],
  work: [
    "工作经验",
    "任职经历",
    "实习经历",
    "work experience",
    "professional experience",
    "experience",
    "employment",
  ],
  projects: ["项目经验", "项目实践", "项目介绍", "projects", "project experience"],
  skills: [
    "技能特长",
    "技能清单",
    "技能",
    "技术栈",
    "技术能力",
    "技能专长",
    "skills",
    "technical skills",
  ],
  summary: [
    "个人总结",
    "自我介绍",
    "自我评价",
    "个人优势",
    "profile",
    "summary",
    "professional summary",
    "about me",
  ],
  awards: ["荣誉奖励", "获奖经历", "awards"],
  campus: ["校园经历", "校内经历", "社团经历", "campus experience"],
  research: ["科研经历", "research"],
  portfolio: ["作品展示", "portfolio"],
};
for (const [type, names] of Object.entries(aliases)) {
  for (const name of names) sectionTypes.set(name, type as ResumeSectionType);
}

export function sectionTypeFor(title: string) {
  return sectionTypes.get(
    title
      .replace(/^【(.+)】$/, "$1")
      .replace(/[:：]$/, "")
      .trim()
      .toLowerCase()
  );
}

const profileHeadings =
  /^(?:个人简历|求职简历|简历|基本信息|个人信息|联系方式|求职意向|résumé|resume|curriculum vitae|contact(?: information)?|personal information)$/i;
const email = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const phone = /^\+?[\d(][\d\s().-]{5,}\d$/;
const person =
  /^(?:[\u3400-\u9fff]{2,4}|[A-ZÀ-ÖØ-Þ][\p{L}'’-]+(?: +[A-ZÀ-ÖØ-Þ][\p{L}'’-]+){1,4})$/u;
const basicLabels = {
  full_name: /^(?:姓名|名字|name|full name)$/i,
  phone: /^(?:手机|电话|联系电话|手机号码?|电话号(?:码)?|tel|phone|mobile)$/i,
  email: /^(?:邮箱|电子邮(?:件|箱)|邮件|e-?mail)$/i,
  target_role:
    /^(?:求职岗位|求职职位|意向岗位|目标岗位|求职意向|职位名称|意向职位|目标职位|job title|position)$/i,
  github: /^github$/i,
  website: /^(?:个人网站|个人主页|网站|website)$/i,
  location: /^(?:城市|居住地|所在地|location)$/i,
  expected_city: /^(?:期望城市|意向城市|期望工作地|期望地点|求职城市)$/,
  expected_salary: /^(?:期望薪资|薪资期望)$/,
  job_status: /^(?:求职状态|当前状态|到岗时间)$/,
  age: /^(?:年龄|age)$/i,
  gender: /^(?:性别|gender)$/i,
  degree: /^(?:学历|最高学历|degree)$/i,
  work_years: /^(?:工作年限|工作年数)$/,
  wechat: /^(?:微信号?|wechat)$/i,
};
type ProfileKey = keyof typeof basicLabels;
export const profileLimits: Record<ProfileKey, number> = {
  full_name: 80,
  phone: 40,
  email: 120,
  target_role: 80,
  github: 200,
  website: 200,
  location: 80,
  expected_city: 60,
  expected_salary: 60,
  job_status: 60,
  age: 20,
  gender: 20,
  degree: 40,
  work_years: 40,
  wechat: 80,
};

function profileKey(label: string) {
  const name = label.replace(/[:：]$/, "").trim();
  return (Object.keys(basicLabels) as ProfileKey[]).find((key) => basicLabels[key].test(name));
}

function unmark(part: string) {
  return part.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => a ?? b).trim();
}

export function profilePart(part: string, allowName: boolean): [ProfileKey, string] | undefined {
  const plain = unmark(part)
    .replace(/\[[^\]\n]*\]\((?:mailto:|tel:)([^)\s]+)\)/gi, "$1")
    .replace(/\[(?:github|网站|个人网站|website|portfolio)\]\((https?:\/\/[^\s)]+)\)/gi, "$1");
  const label = /^([^:：]{1,24})\s*[:：]\s*(.+)$/.exec(plain);
  if (label) {
    const key = profileKey(label[1].trim());
    if (key) {
      const value = label[2].trim();
      if (key === "github" || key === "website") {
        const link = /^\[[^\]]*\]\((https?:\/\/[^\s)]+)\)$/i.exec(value);
        if (link) return [key, link[1]];
      }
      return [key, value];
    }
  }
  const value = plain.replace(/^<([^<>\s]+)>$/, "$1");
  if (email.test(value)) return ["email", value];
  if (phone.test(value) && value.replace(/\D/g, "").length >= 7) return ["phone", value];
  if (/^(?:https?:\/\/)?github\.com\/\S+$/i.test(value)) return ["github", value];
  if (/^(?:https?:\/\/|www\.)\S+$/i.test(value)) return ["website", value];
  const name = value.replace(/(?:的(?:个人|求职)?简历|[ ]+(?:résumé|resume))$/i, "").trim();
  if (allowName && person.test(name)) return ["full_name", name];
}

export const escapeImportText = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function inline(text: string, markdown: boolean): string {
  if (!markdown) return escapeImportText(text);
  // Escape every source slice, including raw HTML. Only these text marks create elements.
  const marks =
    /\*\*([^*\n]+)\*\*|__([^_\n]+)__|`([^`\n]+)`|\[([^\[\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/gi;
  let result = "";
  let end = 0;
  for (const m of text.matchAll(marks)) {
    result += escapeImportText(text.slice(end, m.index));
    if (m[4]) result += `<a href="${escapeImportText(m[5])}">${escapeImportText(m[4])}</a>`;
    else if (m[3]) result += `<code>${escapeImportText(m[3])}</code>`;
    else result += `<strong>${escapeImportText(m[1] ?? m[2])}</strong>`;
    end = m.index + m[0].length;
  }
  return result + escapeImportText(text.slice(end));
}

const listMarker = /^(?:(?:[-*+]\s+|[•●▪]\s*)|(\d{1,3})[.)、]\s+)(.+)$/;
function richText(lines: readonly string[], markdown: boolean): string {
  let html = "";
  let list = "";
  for (const line of lines) {
    const bullet = listMarker.exec(line);
    const nextList = bullet ? (bullet[1] ? "ol" : "ul") : "";
    if (list !== nextList) {
      if (list) html += `</${list}>`;
      if (nextList) html += bullet?.[1] ? `<ol start="${bullet[1]}">` : "<ul>";
      list = nextList;
    }
    if (bullet) html += `<li><p>${inline(bullet[2], markdown)}</p></li>`;
    else if (line) html += `<p>${inline(line, markdown)}</p>`;
  }
  return list ? html + `</${list}>` : html;
}

// One rich-text field can contain up to 20,000 characters in the saved/printed contract.
function richTextParts(lines: readonly string[], markdown: boolean): string[] {
  const html = richText(lines, markdown);
  if (html.length <= 20_000) return [html];
  const parts = lines.length === 1 ? Array.from(lines[0]) : lines;
  const mid = Math.ceil(parts.length / 2);
  const left = parts.slice(0, mid);
  const right = parts.slice(mid);
  return lines.length === 1
    ? [...richTextParts([left.join("")], markdown), ...richTextParts([right.join("")], markdown)]
    : [...richTextParts(left, markdown), ...richTextParts(right, markdown)];
}

interface ImportedSection {
  title: string;
  type: ResumeSectionType;
  lines: string[];
}

export const monthRange =
  /\b((?:19|20)\d{2})[-./年](1[0-2]|0?[1-9])月?\s*(?:(?:[~～—–-]|至|to)\s*(?:((?:19|20)\d{2})[-./年](1[0-2]|0?[1-9])月?|至今|现在|present|current)|至今|present|current)(?!\d)/i;

export const roleEnding =
  /(师|员|经理|主管|总监|主任|助理|实习生|负责人|开发|设计|运营|策划|社长|组长|志愿者)$/;

export const degree = /(?:博士|硕士|本科|学士|大专|专科|研究生)/;
export const shortCity = /^[\p{Script=Han}]{2,8}$/u;
export const entryUrl = /^https?:\/\/[^\s<>"]{1,292}$/i;

// The exported contact header prints the intention as a separate row without labels.
export function readIntention(basics: BasicsSection, cells: string[]) {
  if (basics.target_role || !cells.length || !basics.full_name || !(basics.phone || basics.email))
    return;
  const withStatus =
    /^(在职|离职|应届|在校|在读|实习中|待业|求职中|自由职业)/.test(cells[0]) && cells.length >= 2;
  const [target_role, expected_city, ...rest] = withStatus ? cells.slice(1) : cells;
  if (
    !target_role ||
    target_role.length > profileLimits.target_role ||
    rest.length ||
    /[：:，。]/.test(target_role) ||
    (expected_city && (basics.expected_city || expected_city.length > profileLimits.expected_city))
  )
    return;
  if (withStatus) {
    if (basics.job_status || cells[0].length > profileLimits.job_status) return;
  } else if (!roleEnding.test(target_role) || (expected_city && !shortCity.test(expected_city)))
    return;
  return {
    target_role,
    ...(expected_city && { expected_city }),
    ...(withStatus && { job_status: cells[0] }),
  };
}

export function matchesContactUrl(label: string, url: string) {
  return (
    entryUrl.test(url) &&
    url.replace(/^https?:\/\//i, "").replace(/\/$/, "") === label.replace(/\/$/, "")
  );
}

function wordContactRow(title: string) {
  const row = title.replace(/\s+•\s+/g, " | ");
  const contact = /^\[\s*([^\]]+)\]\((https?:\/\/[^\s)]+)\)(?:(?:\s*\|\s*| {2,})(.+))?$/i.exec(row);
  if (!contact) return row;
  const [, label, url, city] = contact;
  if (city && !shortCity.test(city)) return row;
  if (!matchesContactUrl(label, url)) return row;
  return city ? url + "|所在地：" + city : url;
}

function documentLines(text: string, markdown: boolean, word: boolean) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r\n?|\n|\f/)
    .map((s) => s.trim());
  if (!word && !markdown) return lines;
  const result: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i],
      next = lines[i + 1];
    if (line && line.length <= 160) {
      // Some Word converters emit table cells as separate paragraphs.
      if (
        word &&
        next &&
        !sectionTypeFor(line) &&
        profileKey(line) &&
        !profileKey(next) &&
        !sectionTypeFor(next) &&
        !/[:：]/.test(next.replace(/^https?:\/\//, ""))
      ) {
        result.push(line.replace(/[:：]$/, "") + "：" + next);
        i++;
        continue;
      }
      const dates = lines[i + 2];
      if (
        word &&
        next &&
        next.length < 60 &&
        dates &&
        monthRange.exec(dates)?.[0] === dates &&
        !sectionTypeFor(line) &&
        !sectionTypeFor(next) &&
        !/[。！？，：]/.test(line + next) &&
        (roleEnding.test(next) || degree.test(next))
      ) {
        result.push([line, next, dates].join(" | "));
        i += 2;
        continue;
      }
      if (markdown && /^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) continue;
      if (
        markdown &&
        next &&
        line.includes("|") &&
        /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/.test(next)
      ) {
        if (/(?:学校|专业|单位|公司|职位|岗位|角色|时间|日期|项目名称)/.test(line)) {
          i++;
          continue;
        }
      }
    }
    result.push(line);
  }
  return result;
}

function experienceItems(
  section: ImportedSection,
  id: string,
  markdown: boolean,
  word: boolean
): ResumeSectionItem[] {
  const items: ResumeSectionItem[] = [];
  const role = section.type === "education" ? degree : roleEnding;
  let heading = "";
  let body: string[] = [];
  function finish() {
    if (!heading && !body.some(Boolean)) return;
    const department =
      section.type === "work" && markdown ? /\|\s*部门：([^|]+)$/.exec(heading) : null;
    if (department) heading = heading.slice(0, department.index).trim();
    const match = monthRange.exec(heading);
    const date = match && heading.replace(match[0], "").replace(/[|｜\s]/g, "") ? match : null;
    const columns = (date ? heading.replace(date[0], "") : heading)
      .split(/[|｜\t]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const [label = "", ...rest] = columns;
    let first = label;
    let location = "";
    // Word tab stops separate dates, double spaces separate the role and city.
    const parts = word && date && !rest.length ? first.split(/ {2,}/) : [first];
    if (
      section.type === "work" &&
      parts.length >= 3 &&
      role.test(parts[2]) &&
      workFields({ subtitle: parts[1] + " " + parts[2] }).department
    )
      parts.splice(1, 2, parts[1] + " " + parts[2]);
    if (
      parts.length >= 2 &&
      parts.length <= 3 &&
      role.test(parts[1]) &&
      (parts.length === 2 || shortCity.test(parts[2]))
    ) {
      first = parts[0];
      rest.push(parts[1]);
      location = parts[2] ?? "";
    }
    // Single-column documents often put the role or degree below the date row.
    const sub = markdown ? unmark(body[0] ?? "") : (body[0] ?? "");
    const details = word ? sub.split(/ {2,}/) : [sub];
    if (
      date &&
      !rest.length &&
      sub &&
      sub.length <= 80 &&
      !listMarker.test(sub) &&
      !/[：:，。；]/.test(sub) &&
      role.test(details[0]) &&
      (details.length === 1 || (details.length === 2 && shortCity.test(details[1])))
    ) {
      rest.push(details[0]);
      if (details.length === 2) location = details[1];
      else if (parts.length === 2 && shortCity.test(parts[1])) {
        first = parts[0];
        location = parts[1];
      }
      body.shift();
    }
    const link = markdown ? /^\[([^\]]+)\]\((https?:\/\/[^\s)]{1,290})\)$/i.exec(first) : null;
    const title = link?.[1] ?? first;
    if (
      section.type === "work" &&
      rest.length >= 2 &&
      role.test(rest.at(-2)!) &&
      shortCity.test(rest.at(-1)!) &&
      !role.test(rest.at(-1)!)
    )
      location = rest.pop()!;
    const subtitle = rest.join(" | ");
    const url = link?.[2] ?? (entryUrl.test(body[0] ?? "") ? body.shift()! : "");
    for (const [index, content_html] of richTextParts(body, markdown).entries()) {
      items.push({
        id: `${id}-${items.length + 1}`,
        title: index ? "" : title,
        ...(section.type === "work" && !index
          ? workFields({ subtitle, department: department?.[1].trim() })
          : { subtitle: index ? "" : subtitle }),
        start_month: !index && date ? `${date[1]}-${date[2].padStart(2, "0")}` : "",
        end_month: !index && date?.[3] ? `${date[3]}-${date[4].padStart(2, "0")}` : "",
        is_current: !index && !!date && !date[3],
        location: index ? "" : location,
        link: index ? "" : url,
        content_html,
      });
    }
    heading = "";
    body = [];
  }
  for (let i = 0; i < section.lines.length; i++) {
    let line = section.lines[i];
    // A two-row Word heading can put the city opposite the company and dates opposite the role.
    const next = section.lines[i + 1];
    if (
      word &&
      markdown &&
      line.startsWith("**") &&
      next?.includes("\t") &&
      line.length + next.length <= 160
    ) {
      const [company, city, extra] = unmark(line).split("\t");
      const [position, dates, tail] = unmark(next).split("\t");
      if (
        company &&
        !extra &&
        !tail &&
        role.test(position) &&
        dates &&
        monthRange.exec(dates)?.[0] === dates &&
        (!city || shortCity.test(city))
      ) {
        line = [company, position, city].filter(Boolean).join("  ") + "\t" + dates;
        i++;
      }
    }
    if (heading && !monthRange.test(heading) && monthRange.exec(line)?.[0] === line) {
      heading += " | " + line;
      continue;
    }
    const subheading = markdown ? /^#{3,6}\s+(.+)$/.exec(line) : null;
    const candidate = markdown ? unmark(subheading?.[1] ?? line) : line;
    if (
      candidate &&
      candidate.length <= 160 &&
      !listMarker.test(candidate) &&
      (subheading ||
        (!heading && !body.some(Boolean)) ||
        (monthRange.test(candidate) &&
          (/[|｜\t]/.test(candidate) ||
            (candidate.length <= 90 &&
              !/[。！？，]/.test(candidate) &&
              monthRange.exec(candidate)?.[0] !== candidate))))
    ) {
      finish();
      heading = candidate;
    } else {
      body.push(line);
    }
  }
  finish();
  return items;
}

/** Map extracted document text into the same independently editable sections as a new resume. */
export function parseImportedResume(text: string, format: string): ResumeContent {
  return reviewImportedResume(text, format).content;
}

/** Keep the original unclassified lines separate until the user confirms their destination. */
export function reviewImportedResume(
  text: string,
  format: string,
  assignment?: { text: string; target: string }
) {
  for (const value of [text, assignment?.text ?? ""]) {
    if (value.length > 200000 || (value.length > 100000 && Array.from(value).length > 100000))
      throw new DraftError("简历文字超过 10 万字，请精简后重新导入。");
    if (/[\x00-\x08\x0b\x0e-\x1f]/.test(value))
      throw new DraftError("无法读取文字编码，请检查文件格式或粘贴正文。");
  }
  const markdown = format === "docx-markdown" || /^(?:\.)?(?:md|markdown)$/i.test(format);
  const word = format === "docx-markdown" || /^docx?$/i.test(format);
  const basics = { ...createEmptyBasics() };
  const groups: ImportedSection[] = [];
  const unassigned: string[] = [];
  let section: ImportedSection | undefined;
  let mayBeName = true;

  for (const line of documentLines(text, markdown, word)) {
    if (line.length > 1000) {
      (section?.lines ?? unassigned).push(line);
      mayBeName = false;
      continue;
    }
    const heading = markdown ? /^(#{1,6})\s+(.+)$/.exec(line) : null;
    const title = unmark(heading?.[2].replace(/\s+#+$/, "") ?? line);
    const key = title
      .replace(/^【(.+)】$/, "$1")
      .replace(/[:：]$/, "")
      .trim()
      .toLowerCase();
    const type = sectionTypeFor(key);
    if (type) {
      section = { title: title.replace(/[:：]$/, ""), type, lines: [] };
      groups.push(section);
      continue;
    }
    if (!section && profileHeadings.test(key)) continue;
    if (!section && line) {
      const leftovers: string[] = [];
      const parts = (word ? wordContactRow(title) : title)
        .replace(/^[-*+•]\s+/, "")
        .replace(/\[[^\]\n]*\]\((?:mailto:|tel:)([^)\s]+)\)/gi, "$1")
        // PDF text often puts further details directly after the email in the same row.
        .replace(/([^\s@|｜;；]+@[^\s@|｜;；]+\.[^\s@|｜;；]+)(?=\s)/g, "$1|")
        .split(/\s*[|｜;；\t]\s*|\s+[-–—·]\s+|\s+(?=[\p{L}]{1,12}[:：])|\s+(?=[^\s@]+@[^\s@]+\.)/u)
        .filter(Boolean);
      const intention = readIntention(
        basics,
        parts.flatMap((part) => part.split(/ {2,}/))
      );
      if (intention) {
        Object.assign(basics, intention);
        continue;
      }
      for (let i = 0; i < parts.length; i++) {
        // Word tables often put a field label and its value into adjacent cells.
        let part = parts[i].trim();
        const next = parts[i + 1];
        if (profileKey(part) && next && !profileKey(next))
          part = part.replace(/[:：]$/, "") + "：" + parts[++i];
        if (
          i === 1 &&
          basics.full_name &&
          mayBeName &&
          !/[:：]/.test(part) &&
          roleEnding.test(part)
        )
          part = "职位名称：" + part;
        const field = profilePart(part, mayBeName);
        if (field && field[1].length <= profileLimits[field[0]] && !basics[field[0]])
          basics[field[0]] = field[1];
        else leftovers.push(part);
      }
      mayBeName = false;
      if (!leftovers.length) continue;
      if (leftovers.length < parts.length) {
        const intention = readIntention(basics, leftovers);
        if (intention) Object.assign(basics, intention);
        else unassigned.push(leftovers.join(" | "));
        continue;
      }
    }
    if (
      heading &&
      (heading[1].length === 2 || (section && heading[1].length === 1)) &&
      title.length <= 60
    ) {
      section = { title, type: "custom", lines: [] };
      groups.push(section);
    } else if (section) section.lines.push(line);
    else if (line) unassigned.push(line);
  }

  const pending = unassigned.join("\n");
  const lines = assignment ? assignment.text.split(/\r?\n/).map((line) => line.trim()) : unassigned;
  const destinations = groups.map((group, index) => ({ id: String(index), title: group.title }));
  if (lines.some(Boolean)) {
    const target = assignment?.target ? groups[Number(assignment.target)] : undefined;
    if (target) {
      target.lines.push(...lines);
    } else {
      groups.unshift({ title: "补充信息", type: "custom", lines });
    }
  }
  const sections: ResumeSection[] = [];
  for (const [index, group] of groups.entries()) {
    const id = `sec-import-${index + 1}`;
    const section = { id, type: group.type, title: group.title, visible: true };
    if (isRichTextOnlySection(group.type)) {
      for (const [part, rich_text_html] of richTextParts(group.lines, markdown).entries()) {
        sections.push({ ...section, id: part ? `${id}-${part}` : id, items: [], rich_text_html });
      }
    } else {
      sections.push({
        ...section,
        items: experienceItems(group, id, markdown, word),
        rich_text_html: "",
      });
    }
  }
  basics.visible_optional_fields = getVisibleOptionalFields(basics);
  const content: ResumeContent = { basics, sections, style_overrides: {} };
  if (!hasVisibleResumeContent(content))
    throw new DraftError("未找到可导入的简历正文，请检查文件内容。");
  return { content, pending, destinations };
}

export interface ImportedResumeSummary {
  readonly fullName: string;
  readonly contactCount: number;
  readonly sectionCount: number;
  readonly itemCount: number;
  readonly sectionTitles: readonly string[];
}

export function summarizeResumeContent(content: ResumeContent): ImportedResumeSummary {
  const contactCount = [
    content.basics.phone,
    content.basics.email,
    content.basics.location,
    content.basics.github,
    content.basics.website,
    content.basics.wechat,
  ].filter((value) => value.trim().length > 0).length;
  const visibleSections = content.sections.filter((section) => section.visible);
  const itemCount = visibleSections.reduce((sum, section) => sum + section.items.length, 0);
  return {
    fullName: content.basics.full_name.trim(),
    contactCount,
    sectionCount: visibleSections.length,
    itemCount,
    sectionTitles: visibleSections.map((section) => section.title),
  };
}
