import { DraftError } from "@/lib/storage/draft-error";
import {
  createDefaultSections,
  createEmptyBasics,
  getVisibleOptionalFields,
  hasVisibleResumeContent,
  isRichTextOnlySection,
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
  projects: ["项目经验", "项目实践", "projects"],
  skills: ["技能特长", "技能清单", "技能", "技术栈", "skills", "technical skills"],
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
  target_role: /^(?:意向岗位|目标岗位|求职意向|职位名称|意向职位|目标职位|job title)$/i,
  github: /^github$/i,
  website: /^(?:个人网站|个人主页|网站|website)$/i,
  location: /^(?:城市|居住地|所在地|location)$/i,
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
};

function profileKey(label: string) {
  const name = label.replace(/[:：]$/, "").trim();
  return (Object.keys(basicLabels) as ProfileKey[]).find((key) => basicLabels[key].test(name));
}

export function profilePart(part: string, allowName: boolean): [ProfileKey, string] | undefined {
  const plain = part.replace(/\*\*([^*]+)\*\*/g, "$1");
  const label = /^([^:：]{1,24})\s*[:：]\s*(.+)$/.exec(plain);
  if (label) {
    const key = profileKey(label[1].trim());
    if (key) return [key, label[2].trim()];
  }
  const link = /^\[(?:github|网站|个人网站|website|portfolio)\]\((https?:\/\/[^\s)]+)\)$/i.exec(
    plain
  );
  const value = link?.[1] ?? plain.replace(/^\[([^\]]+)\]\((?:mailto:|tel:)\1\)$/i, "$1");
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
  /\b((?:19|20)\d{2})[-./年](0?[1-9]|1[0-2])月?\s*(?:[~～—–-]|至|to)\s*(?:((?:19|20)\d{2})[-./年](0?[1-9]|1[0-2])月?|至今|现在|present|current)(?!\d)/i;

function experienceItems(
  section: ImportedSection,
  id: string,
  markdown: boolean
): ResumeSectionItem[] {
  const items: ResumeSectionItem[] = [];
  let heading = "";
  let body: string[] = [];
  function finish() {
    if (!heading && !body.some(Boolean)) return;
    const match = monthRange.exec(heading);
    const date = match && heading.replace(match[0], "").replace(/[|｜\s]/g, "") ? match : null;
    const columns = (date ? heading.replace(date[0], "") : heading)
      .split(/[|｜\t]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const [title = "", ...rest] = columns;
    const subtitle = rest.join(" | ");
    for (const [index, content_html] of richTextParts(body, markdown).entries()) {
      items.push({
        id: `${id}-${items.length + 1}`,
        title: index ? "" : title,
        subtitle: index ? "" : subtitle,
        start_month: !index && date ? `${date[1]}-${date[2].padStart(2, "0")}` : "",
        end_month: !index && date?.[3] ? `${date[3]}-${date[4].padStart(2, "0")}` : "",
        is_current: !index && !!date && !date[3],
        location: "",
        link: "",
        content_html,
      });
    }
    heading = "";
    body = [];
  }
  for (const line of section.lines) {
    if (heading && !monthRange.test(heading) && monthRange.exec(line)?.[0] === line) {
      heading += " | " + line;
      continue;
    }
    const subheading = markdown ? /^#{3,6}\s+(.+)$/.exec(line) : null;
    const candidate = subheading?.[1] ?? line;
    if (
      candidate &&
      candidate.length <= 160 &&
      !listMarker.test(candidate) &&
      (subheading ||
        (!heading && !body.some(Boolean)) ||
        (monthRange.test(candidate) && /[|｜\t]/.test(candidate)))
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
  const markdown = /^(?:\.)?(?:md|markdown)$/i.test(format);
  const basics = { ...createEmptyBasics() };
  const groups: ImportedSection[] = [];
  const unassigned: string[] = [];
  let section: ImportedSection | undefined;
  let mayBeName = true;

  for (const raw of text.replace(/^\uFEFF/, "").split(/\r\n?|\n/)) {
    const line = raw.trim();
    if (line.length > 1000) {
      (section?.lines ?? unassigned).push(line);
      mayBeName = false;
      continue;
    }
    const heading = markdown ? /^(#{1,6})\s+(.+)$/.exec(line) : null;
    const title = (heading?.[2].replace(/\s+#+$/, "") ?? line)
      .replace(/^\*\*(.+)\*\*$/, "$1")
      .trim();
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
      const parts = title
        // PDF text often puts further details directly after the email in the same row.
        .replace(/([^\s@|｜;；]+@[^\s@|｜;；]+\.[^\s@|｜;；]+)(?=\s)/g, "$1|")
        .split(/\s*[|｜;；\t]\s*|\s+[-–—]\s+|\s+(?=[\p{L}]{1,12}[:：])|\s+(?=[^\s@]+@[^\s@]+\.)/u)
        .filter(Boolean);
      for (let i = 0; i < parts.length; i++) {
        // Word tables often put a field label and its value into adjacent cells.
        let part = parts[i].trim();
        const next = parts[i + 1];
        if (profileKey(part) && next && !profileKey(next))
          part = part.replace(/[:：]$/, "") + "：" + parts[++i];
        const field = profilePart(part, mayBeName);
        if (field && field[1].length <= profileLimits[field[0]] && !basics[field[0]])
          basics[field[0]] = field[1];
        else leftovers.push(part);
      }
      mayBeName = false;
      if (!leftovers.length) continue;
      if (leftovers.length < parts.length) {
        unassigned.push(leftovers.join(" | "));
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
      groups.unshift({ title: assignment ? "补充信息" : "导入正文", type: "custom", lines });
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
        items: experienceItems(group, id, markdown),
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
