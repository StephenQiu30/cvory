import { limits } from "../../api/field-limits.mjs";
import { z } from "zod";

/**
 * Single active modular resume contract (1:1 aligned with backend/openapi.json).
 * Unsupported contract versions are rejected; no backward compatibility is maintained.
 */
export const CVORY_CONTRACT_VERSION = 1 as const;

export const SUPPORTED_TEMPLATE_IDS = [
  "classic-single",
  "compact-single",
  "chinese-letter",
  "billryan-zh",
  "modern-cv",
  "rendercv-harvard",
  "rendercv-ink",
  "rendercv-opal",
  "timeline",
  "project-brief",
  "campus-letter",
  "index-letter",
] as const;

export type SupportedTemplateId = (typeof SUPPORTED_TEMPLATE_IDS)[number];

export const RESUME_SECTION_TYPES = [
  "education",
  "work",
  "projects",
  "skills",
  "campus",
  "awards",
  "other",
  "research",
  "portfolio",
  "summary",
  "custom",
] as const;

export type ResumeSectionType = (typeof RESUME_SECTION_TYPES)[number];
export type AvatarAlignment = "template" | "left" | "right" | "hidden";
export type ResumeFontFamily = "sans" | "serif";
export type ResumeSpacingPreset = "compact" | "standard" | "relaxed";

export interface CustomFieldItem {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly visible: boolean;
}

export const OPTIONAL_BASIC_FIELDS = [
  "gender",
  "age",
  "github",
  "wechat",
  "degree",
  "website",
  "location",
  "expected_salary",
  "work_years",
] as const;
export type OptionalBasicField = (typeof OPTIONAL_BASIC_FIELDS)[number];

export interface BasicsSection {
  /** If omitted, use the default fields plus nonempty imported values. */
  readonly visible_optional_fields?: readonly OptionalBasicField[] | null;
  readonly full_name: string;
  readonly phone: string;
  readonly email: string;
  readonly avatar_url: string;
  readonly avatar_alignment: AvatarAlignment;
  readonly gender: string;
  readonly age: string;
  readonly location: string;
  readonly wechat: string;
  readonly github: string;
  readonly website: string;
  readonly degree: string;
  readonly work_years: string;
  readonly expected_salary: string;
  readonly job_status: string;
  readonly target_role: string;
  readonly expected_city: string;
  readonly custom_fields: readonly CustomFieldItem[];
}

export interface ResumeSectionItem {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly department?: string;
  readonly start_month: string;
  readonly end_month: string;
  readonly is_current: boolean;
  readonly location: string;
  readonly link: string;
  readonly content_html: string;
}

export interface ResumeSection {
  readonly id: string;
  readonly type: ResumeSectionType;
  readonly title: string;
  readonly visible: boolean;
  readonly items: readonly ResumeSectionItem[];
  readonly rich_text_html: string;
}

export interface StyleOverrides {
  readonly font_family?: ResumeFontFamily | null;
  readonly font_size_pt?: 9 | 10 | 11 | 12 | null;
  readonly line_height?: number | null;
  readonly spacing?: ResumeSpacingPreset | null;
  readonly accent_color?: string | null;
}

export interface ResumeStyleSettings {
  readonly font_family: ResumeFontFamily;
  readonly font_size_pt: 9 | 10 | 11 | 12;
  readonly line_height: number;
  readonly spacing: ResumeSpacingPreset;
  readonly accent_color: string;
}

export interface ResumeContent {
  readonly basics: BasicsSection;
  readonly style_overrides: StyleOverrides;
  readonly sections: readonly ResumeSection[];
}

export interface LocalEdition {
  readonly id: string;
  readonly name: string;
  readonly saved_at: string;
  readonly title: string;
  readonly template_id: SupportedTemplateId;
  readonly content: ResumeContent;
}

export const MAX_NAMED_EDITIONS = 5;

export interface LocalResumeDocument {
  readonly named_editions?: readonly LocalEdition[];
  readonly previous_edition?: LocalEdition;
  readonly id: string;
  readonly contract_version: 1;
  readonly title: string;
  readonly template_id: SupportedTemplateId;
  readonly version: number;
  readonly remote_id?: string;
  readonly owner_id?: string;
  readonly pending_sync?: string;
  readonly share_enabled?: boolean;
  readonly share_token?: string | null;
  readonly content: ResumeContent;
  readonly updated_at: string;
}

export const storedResumeSchema = z.object({
  contract_version: z.literal(CVORY_CONTRACT_VERSION),
  title: z.string().min(1).max(120),
  template_id: z.enum(SUPPORTED_TEMPLATE_IDS),
  content: z.object({
    basics: z.object({
      visible_optional_fields: z.array(z.enum(OPTIONAL_BASIC_FIELDS)).nullish(),
      full_name: z.string().default(""),
      phone: z.string().default(""),
      email: z.string().default(""),
      avatar_url: z.string().default(""),
      avatar_alignment: z.enum(["template", "left", "right", "hidden"]).default("right"),
      gender: z.string().default(""),
      age: z.string().default(""),
      location: z.string().default(""),
      wechat: z.string().default(""),
      github: z.string().default(""),
      website: z.string().default(""),
      degree: z.string().default(""),
      work_years: z.string().default(""),
      expected_salary: z.string().default(""),
      job_status: z.string().default(""),
      target_role: z.string().default(""),
      expected_city: z.string().default(""),
      custom_fields: z
        .array(
          z.object({
            id: z.string().min(1),
            label: z.string().min(1),
            value: z.string().default(""),
            visible: z.boolean().default(true),
          })
        )
        .default([]),
    }),
    style_overrides: z
      .object({
        font_family: z.enum(["sans", "serif"]).nullable().optional(),
        font_size_pt: z
          .union([z.literal(9), z.literal(10), z.literal(11), z.literal(12)])
          .nullable()
          .optional(),
        line_height: z.number().min(1.1).max(2.0).nullable().optional(),
        spacing: z.enum(["compact", "standard", "relaxed"]).nullable().optional(),
        accent_color: z.string().nullable().optional(),
      })
      .default({}),
    sections: z.array(
      z.object({
        id: z.string().min(1),
        type: z.enum(RESUME_SECTION_TYPES),
        title: z.string().min(1),
        visible: z.boolean().default(true),
        items: z
          .array(
            z.object({
              id: z.string().min(1),
              title: z.string().default(""),
              subtitle: z.string().default(""),
              department: z.string().optional(),
              start_month: z.string().default(""),
              end_month: z.string().default(""),
              is_current: z.boolean().default(false),
              location: z.string().default(""),
              link: z.string().default(""),
              content_html: z.string().default(""),
            })
          )
          .default([]),
        rich_text_html: z.string().default(""),
      })
    ),
  }),
});

// Keep stored data readable when a remote constraint becomes stricter.
export const resumeJsonBackupSchema = storedResumeSchema.extend({
  content: storedResumeSchema.shape.content.superRefine((content, ctx) => {
    function check(fields: object, bounds: Record<string, number>, path: (string | number)[]) {
      for (const [field, max] of Object.entries(bounds)) {
        const value = (fields as Record<string, unknown>)[field];
        if (typeof value === "string" && value.length > max && Array.from(value).length > max)
          ctx.addIssue({
            code: "custom",
            path: [...path, field],
            message: "最多允许 " + max + " 个字符",
          });
      }
    }
    check(content.basics, limits.BasicsSection, ["basics"]);
    content.basics.custom_fields.forEach((field, i) =>
      check(field, limits.CustomFieldItem, ["basics", "custom_fields", i])
    );
    content.sections.forEach((section, i) => {
      check(section, limits.ResumeSection, ["sections", i]);
      section.items.forEach((item, j) =>
        check(item, limits.ResumeSectionItem, ["sections", i, "items", j])
      );
    });
  }),
});

export function resumeLimitMessage(error: unknown) {
  if (!(error instanceof z.ZodError)) return;
  const issue = error.issues.find((item) => item.code === "custom");
  if (!issue) return;
  const labels: Record<string, string> = {
    full_name: "姓名",
    phone: "电话",
    email: "邮箱",
    department: "部门",
    title: "标题",
    content_html: "条目正文（含格式）",
    rich_text_html: "章节正文（含格式）",
    link: "链接",
    avatar_url: "头像数据",
    location: "地点",
    subtitle: "副标题",
    label: "字段名",
    value: "字段值",
  };
  return (labels[String(issue.path.at(-1))] ?? "超长字段") + issue.message + "，请缩短后重试。";
}

export type ResumeJsonBackup = z.infer<typeof resumeJsonBackupSchema>;

export function isRichTextOnlySection(type: ResumeSectionType): boolean {
  return type === "skills" || type === "summary";
}

export function isDateRangeInverted(
  startMonth: string,
  endMonth: string,
  isCurrent: boolean
): boolean {
  if (isCurrent) {
    return false;
  }
  const start = startMonth.trim();
  const end = endMonth.trim();
  if (!start || !end) {
    return false;
  }
  return end < start;
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getVisibleOptionalFields(basics: BasicsSection): readonly OptionalBasicField[] {
  return (
    basics.visible_optional_fields ??
    OPTIONAL_BASIC_FIELDS.filter(
      (key) => key === "degree" || key === "website" || Boolean(basics[key]?.trim())
    )
  );
}

function profileLink(text: string): { text: string; href?: string } {
  // Bare domains are common in imported résumés. Other input stays readable as text.
  const candidate = /^https?:\/\//i.test(text)
    ? text
    : /^[\p{L}\d-]+(?:\.[\p{L}\d-]+)+(?::\d+)?(?:[/?#]|$)/u.test(text)
      ? `https://${text}`
      : "";
  if (!candidate || /\s/.test(candidate)) return { text };
  try {
    const url = new URL(candidate);
    return url.username || url.password ? { text } : { text, href: url.href };
  } catch {
    return { text };
  }
}

export function visibleAvatarUrl(basics: BasicsSection): string {
  return basics.avatar_alignment === "hidden" ? "" : (basics.avatar_url?.trim() ?? "");
}

export interface HeaderField {
  customId?: string;
  kind:
    | OptionalBasicField
    | "phone"
    | "email"
    | "job_status"
    | "target_role"
    | "expected_city"
    | "custom";
  text: string;
  href?: string;
}

export const HEADER_FIELD_LABELS = {
  phone: "电话",
  email: "邮箱",
  gender: "性别",
  age: "年龄",
  degree: "学历",
  work_years: "工作年限",
  github: "GitHub",
  wechat: "微信号",
  website: "个人网站",
  location: "城市",
  custom: "自定义字段",
  job_status: "当前状态",
  target_role: "职位名称",
  expected_city: "期望工作地",
  expected_salary: "期望薪资",
} satisfies Record<HeaderField["kind"], string>;

/** One public header for the editor preview, PDF, read-only share and Markdown. */
export function getBasicHeader(b: BasicsSection) {
  const enabled = new Set(getVisibleOptionalFields(b));
  const value = (key: OptionalBasicField) => (enabled.has(key) ? b[key]?.trim() || "" : "");
  const name = b.full_name.trim();
  const avatarUrl = visibleAvatarUrl(b);
  const age = value("age");
  const wechat = value("wechat");
  const contacts: HeaderField[] = [
    { kind: "phone", text: b.phone.trim() },
    { kind: "email", text: b.email.trim() },
    { kind: "gender", text: value("gender") },
    { kind: "age", text: age && (/岁$/.test(age) ? age : `${age}岁`) },
    { kind: "degree", text: value("degree") },
    { kind: "work_years", text: value("work_years") },
  ];
  const links: HeaderField[] = [
    { kind: "github", ...profileLink(value("github")) },
    { kind: "wechat", text: wechat ? `微信：${wechat}` : "" },
    { kind: "website", ...profileLink(value("website")) },
    { kind: "location", text: value("location") },
    ...b.custom_fields
      .filter((field) => field.visible)
      .map((field): HeaderField => ({
        kind: "custom",
        customId: field.id,
        text: field.value.trim() ? `${field.label}：${field.value.trim()}` : "",
      })),
  ];
  const intention: HeaderField[] = [
    { kind: "job_status", text: b.job_status.trim() },
    { kind: "target_role", text: b.target_role.trim() },
    { kind: "expected_city", text: b.expected_city.trim() },
    { kind: "expected_salary", text: value("expected_salary") },
  ];
  const rows = [contacts, links, intention].map((row) => row.filter((field) => field.text));
  return {
    name,
    avatarUrl,
    rows,
    hasContent: Boolean(name || avatarUrl || rows.some((row) => row.length)),
  };
}

// Only infer a department from a clearly separated work heading. An explicit
// empty department means the author has already chosen to leave it blank.
export function workFields(item: Pick<ResumeSectionItem, "department" | "subtitle">) {
  const { department, subtitle } = item;
  if (department !== undefined) return { department, subtitle };
  const match =
    /^([\p{Script=Han}A-Za-z0-9]{1,30}(?:部|中心|团队|组))(?:\s*\|\s*|\s+)([^|]+)$/u.exec(subtitle);
  return match ? { department: match[1], subtitle: match[2] } : { department: "", subtitle };
}

export function hasPrintableItemContent(item: ResumeSectionItem): boolean {
  return Boolean(
    item.title.trim() ||
    item.department?.trim() ||
    item.subtitle.trim() ||
    stripHtmlToText(item.content_html)
  );
}

export function hasVisibleResumeContent(content: ResumeContent): boolean {
  return (
    getBasicHeader(content.basics).hasContent ||
    content.sections.some(
      (section) =>
        section.visible &&
        (isRichTextOnlySection(section.type)
          ? Boolean(stripHtmlToText(section.rich_text_html))
          : section.items.some(hasPrintableItemContent))
    )
  );
}

export function createEmptyBasics(): BasicsSection {
  return {
    full_name: "",
    phone: "",
    email: "",
    avatar_url: "",
    avatar_alignment: "template",
    gender: "",
    age: "",
    location: "",
    wechat: "",
    github: "",
    website: "",
    degree: "",
    work_years: "",
    expected_salary: "",
    job_status: "",
    target_role: "",
    expected_city: "",
    custom_fields: [],
  };
}

export function createDefaultSections(): readonly ResumeSection[] {
  return [
    {
      id: "sec-work",
      type: "work",
      title: "工作经历",
      visible: true,
      items: [],
      rich_text_html: "",
    },
    {
      id: "sec-projects",
      type: "projects",
      title: "项目经历",
      visible: true,
      items: [],
      rich_text_html: "",
    },
    {
      id: "sec-education",
      type: "education",
      title: "教育经历",
      visible: true,
      items: [],
      rich_text_html: "",
    },
    {
      id: "sec-skills",
      type: "skills",
      title: "专业技能",
      visible: true,
      items: [],
      rich_text_html: "",
    },
    {
      id: "sec-campus",
      type: "campus",
      title: "大学信息",
      visible: false,
      items: [],
      rich_text_html: "",
    },
    {
      id: "sec-awards",
      type: "awards",
      title: "荣誉奖项",
      visible: false,
      items: [],
      rich_text_html: "",
    },
    {
      id: "sec-other",
      type: "other",
      title: "其他经历",
      visible: false,
      items: [],
      rich_text_html: "",
    },
    {
      id: "sec-research",
      type: "research",
      title: "研究经历",
      visible: false,
      items: [],
      rich_text_html: "",
    },
    {
      id: "sec-portfolio",
      type: "portfolio",
      title: "作品集",
      visible: false,
      items: [],
      rich_text_html: "",
    },
    {
      id: "sec-summary",
      type: "summary",
      title: "个人简介",
      visible: false,
      items: [],
      rich_text_html: "",
    },
  ];
}

export function createEmptyResumeContent(): ResumeContent {
  return {
    basics: createEmptyBasics(),
    style_overrides: {},
    sections: createDefaultSections(),
  };
}
