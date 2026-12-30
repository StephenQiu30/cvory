import {
  getBasicHeader,
  hasPrintableItemContent,
  hasVisibleResumeContent,
  isRichTextOnlySection,
  stripHtmlToText,
  type LocalResumeDocument,
  type ResumeContent,
  type ResumeSection,
  type ResumeSectionItem,
} from "@/lib/contract/contract";

/** Item titles and section labels may repeat. Selection always follows the document IDs. */
export interface Selection {
  sectionId: string;
  itemId?: string;
  field?: string;
}

export interface PreviewSelection extends Selection {
  trial: boolean;
}

export const startSelection: Selection = { sectionId: "basics", field: "full_name" };

export function resolveSelection(content: ResumeContent, requested: Selection): Selection {
  if (requested.sectionId === "basics") return requested;
  const section = content.sections.find((s) => s.visible && s.id === requested.sectionId);
  if (!section) return startSelection;
  const item = section.items.find((i) => i.id === requested.itemId) ?? section.items[0];
  return { sectionId: section.id, itemId: item?.id, field: requested.field };
}

/** Follow the current visible order even after renaming, hiding or dragging chapters. */
export function nextSection(content: ResumeContent, sectionId: string) {
  const visible = content.sections.filter((section) => section.visible);
  return visible[visible.findIndex((section) => section.id === sectionId) + 1];
}

export function updateSection(
  content: ResumeContent,
  id: string,
  change: (s: ResumeSection) => ResumeSection
): ResumeContent {
  return { ...content, sections: content.sections.map((s) => (s.id === id ? change(s) : s)) };
}

export function replaceItem(section: ResumeSection, item: ResumeSectionItem): ResumeSection {
  return { ...section, items: section.items.map((i) => (i.id === item.id ? item : i)) };
}

const labels = {
  work: ["公司名称", "岗位名称", "工作成果"],
  education: ["学校名称", "专业与学历", "学习经历"],
  projects: ["项目名称", "项目角色", "项目成果"],
  portfolio: ["作品名称", "作品类型", "作品说明"],
  research: ["课题名称", "研究方向", "研究成果"],
  awards: ["奖项名称", "颁发单位", "获奖说明"],
  campus: ["组织名称", "担任职务", "活动经历"],
};
export function entryLabels(type: ResumeSection["type"]) {
  return type in labels ? labels[type as keyof typeof labels] : ["名称", "补充说明", "经历说明"];
}

export function blankItem(id: string): ResumeSectionItem {
  return {
    id,
    title: "",
    subtitle: "",
    start_month: "",
    end_month: "",
    is_current: false,
    location: "",
    link: "",
    content_html: "",
  };
}

export interface Addition {
  section: ResumeSection;
  item?: ResumeSectionItem;
  /** A missing preset or a brand-new named section. Never duplicate an existing ID. */
  createSection: boolean;
}
export function addToContent(content: ResumeContent, addition: Addition): ResumeContent {
  const { section, item, createSection } = addition;
  const append = (s: ResumeSection): ResumeSection => ({
    ...s,
    visible: true,
    ...(item ? { items: [...s.items, item] } : { rich_text_html: section.rich_text_html }),
  });
  if (createSection) return { ...content, sections: [...content.sections, append(section)] };
  return updateSection(content, section.id, append);
}
/** A trial can show a date or city before it has enough content to save. */
export function previewSelection(
  content: ResumeContent,
  selection: Selection,
  trial: boolean
): PreviewSelection | undefined {
  const target = { ...selection, trial };
  if (selection.sectionId === "basics")
    return getBasicHeader(content.basics).hasContent ? target : undefined;
  const section = content.sections.find((s) => s.id === selection.sectionId && s.visible);
  if (!section) return;
  if (isRichTextOnlySection(section.type))
    return stripHtmlToText(section.rich_text_html) ? target : undefined;
  const item = section.items.find((i) => i.id === selection.itemId);
  if (!item) return;
  if (hasPrintableItemContent(item)) return target;
  if (
    trial &&
    (item.start_month.trim() ||
      item.end_month.trim() ||
      item.is_current ||
      item.location.trim() ||
      item.link.trim())
  )
    return target;
}

export function canAdd(addition: Addition) {
  const { section, item } = addition;
  return (
    !!section.title.trim() &&
    (item
      ? hasPrintableItemContent(item) && !dateIssue(item)
      : !!stripHtmlToText(section.rich_text_html))
  );
}

export interface ProofIssue extends Selection {
  message: string;
  blocking: boolean;
}

export function emailIssue(value: string) {
  const email = value.trim();
  return email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "请核对邮箱格式" : "";
}

// Normalize pasted or imported month text without parsing a timezone-dependent Date.
export function monthInput(value: string) {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/^(\d{4})[-./年]?(\d{1,2})月?$/, "$1-$2");
}

export function normalizeMonth(value: string) {
  return monthInput(value).replace(/^(\d{4})-([1-9])$/, "$1-0$2");
}

export function isMonth(value: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function dateIssue(item: ResumeSectionItem) {
  const start = item.start_month.trim(),
    end = item.is_current ? "" : item.end_month.trim();
  if (start && !isMonth(start)) return { field: "start_month", message: "请选择有效的开始月份" };
  if (end && !isMonth(end)) return { field: "end_month", message: "请选择有效的结束月份" };
  if (start && end && end < start)
    return { field: "end_month", message: "结束月份不能早于开始月份" };
}

export function proofread(content: ResumeContent): ProofIssue[] {
  if (!hasVisibleResumeContent(content))
    return [{ ...startSelection, blocking: true, message: "简历还没有内容，去填写" }];
  const issues: ProofIssue[] = [];
  const { email, phone } = content.basics;
  if (emailIssue(email))
    issues.push({
      sectionId: "basics",
      field: "email",
      message: emailIssue(email),
      blocking: true,
    });
  if (!phone.trim() && !email.trim())
    issues.push({
      sectionId: "basics",
      field: "phone",
      message: "建议留下电话或邮箱",
      blocking: false,
    });
  for (const section of content.sections) {
    if (!section.visible || isRichTextOnlySection(section.type)) continue;
    section.items.forEach((item, index) => {
      if (!hasPrintableItemContent(item)) return;
      const issue = dateIssue(item);
      if (issue)
        issues.push({
          sectionId: section.id,
          itemId: item.id,
          blocking: true,
          field: issue.field,
          message: `${section.title}第 ${index + 1} 条，${issue.message}`,
        });
    });
  }
  return issues;
}

/** One optional next action outside the page. Never write, expand or reorder a chapter here. */
export function nextPaperAction(
  content: ResumeContent
): { label: string; target: Selection } | undefined {
  const issues = proofread(content);
  const blocker = issues.find((issue) => issue.blocking);
  if (blocker) {
    if (blocker.field === "email") return { label: "检查邮箱", target: blocker };
    if (blocker.itemId) return { label: "检查经历日期", target: blocker };
  }
  if (!content.basics.full_name.trim()) return { label: "补充姓名", target: startSelection };
  if (issues.some((issue) => issue.field === "phone"))
    return { label: "补充联系方式", target: { sectionId: "basics", field: "phone" } };
  const empty = content.sections.find(
    (s) =>
      s.visible &&
      (isRichTextOnlySection(s.type)
        ? !stripHtmlToText(s.rich_text_html)
        : !s.items.some(hasPrintableItemContent))
  );
  if (empty)
    return {
      label: "接着写" + empty.title,
      target: { sectionId: empty.id, field: isRichTextOnlySection(empty.type) ? "body" : "title" },
    };
}

/** Keep history free of cloud identity, version, claim and share credentials. */
export type Edition = Pick<LocalResumeDocument, "title" | "template_id" | "content">;
export function edition({ title, template_id, content }: Edition): Edition {
  return { title, template_id, content };
}
const absent = (value: unknown) => value === null || value === undefined;

// Schema parsing and JSONB can reorder object keys. Only the order of arrays is meaningful.
function sameFields(a: unknown, b: unknown): boolean {
  // The API fills omitted nullable overrides with null on the first detail read.
  if (a === b || (absent(a) && absent(b))) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a))
    return (
      Array.isArray(b) && a.length === b.length && a.every((item, i) => sameFields(item, b[i]))
    );
  if (Array.isArray(b)) return false;
  const left = a as Record<string, unknown>,
    right = b as Record<string, unknown>;
  return (
    Object.keys(left).every((key) => sameFields(left[key], right[key])) &&
    Object.keys(right).every((key) => Object.hasOwn(left, key) || absent(right[key]))
  );
}

export function sameEdition(a: Edition, b: Edition) {
  return a.title === b.title && a.template_id === b.template_id && sameFields(a.content, b.content);
}
/** Acknowledging the same local edit may only advance its cloud version. */
export function sameRevision(a: LocalResumeDocument, b: LocalResumeDocument) {
  return (
    a.id === b.id && a.owner_id === b.owner_id && a.remote_id === b.remote_id && sameEdition(a, b)
  );
}
export function selectionFieldId(selection: Selection): string {
  const field = selection.field;
  if (selection.sectionId === "basics") {
    const ids: Record<string, string> = {
      full_name: "name",
      avatar_url: "avatar-upload",
      target_role: "role",
      job_status: "job-status",
      expected_city: "expected-city",
      location: "city",
    };
    return "basics-" + (field ? (ids[field] ?? field) : "name");
  }
  return "entry-" + (field ?? "title");
}

export function publicSectionCount(content: ResumeContent) {
  return (
    Number(getBasicHeader(content.basics).hasContent) +
    content.sections.filter(
      (s) =>
        s.visible &&
        (isRichTextOnlySection(s.type)
          ? stripHtmlToText(s.rich_text_html)
          : s.items.some(hasPrintableItemContent))
    ).length
  );
}
