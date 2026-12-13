import themes from "./rendercv.json" with { type: "json" };
import {
  CVORY_CONTRACT_VERSION,
  type LocalResumeDocument,
  type ResumeStyleSettings,
  type StyleOverrides,
  type SupportedTemplateId,
} from "@/lib/contract/contract";

export interface PortraitLayout {
  readonly side: "left" | "right";
  readonly width: number;
  readonly height: number;
  readonly shape: "rectangle" | "circle";
}

export type TemplateCategory = "classic" | "compact" | "letter";

export interface ResumeTemplatePreset {
  readonly id: SupportedTemplateId;
  readonly source?: { name: string; url: string; license: string };
  readonly theme?: (typeof themes)[keyof typeof themes];
  readonly entryLayout?: "inline" | "location-first" | "split";
  readonly category: TemplateCategory;
  readonly badge: string;
  readonly name: string;
  readonly tagline: string;
  readonly scenario: string;
  readonly defaults: ResumeStyleSettings;
  readonly portrait: PortraitLayout;
}

export const TEMPLATE_CATEGORY_FILTERS: readonly {
  readonly value: "all" | TemplateCategory;
  readonly label: string;
}[] = [
  { value: "all", label: "全部" },
  { value: "classic", label: "经典常规" },
  { value: "compact", label: "高密紧凑" },
  { value: "letter", label: "中文长文" },
];

export const ACCENT_COLOR_PRESETS = [
  { name: "墨黑", value: "#171717" },
  { name: "石板蓝", value: "#1e3a5f" },
  { name: "深松绿", value: "#1f4d3a" },
  { name: "暖岩棕", value: "#5c4033" },
  { name: "深靛蓝", value: "#2c3e75" },
] as const;

// Port the upstream YAML to the shared Chinese A4 renderer. Only the fields
// needed for layout are bundled. Local font stacks replace upstream fonts.
function renderCV(key: keyof typeof themes) {
  const theme = themes[key];
  const accent_color =
    "#" +
    theme.name
      .match(/\d+/g)!
      .map((n) => Number(n).toString(16).padStart(2, "0"))
      .join("");
  return {
    theme,
    accent_color,
    source: {
      name: "RenderCV · " + key[0].toUpperCase() + key.slice(1),
      url:
        "https://github.com/rendercv/rendercv/blob/43d4299e96b2926f5cd269298994ea07995ae98d/src/rendercv/schema/models/design/other_themes/" +
        key +
        ".yaml",
      license: "rendercv",
    },
  };
}
const harvard = renderCV("harvard");
const ink = renderCV("ink");
const opal = renderCV("opal");

export const RESUME_TEMPLATE_PRESETS: readonly ResumeTemplatePreset[] = [
  {
    id: "classic-single",
    category: "classic",
    badge: "通用单栏",
    name: "经典单栏",
    portrait: { side: "right", width: 78, height: 102, shape: "rectangle" },
    tagline: "黑色通栏线，岗位独立成行",
    scenario: "通用履历 · 清晰耐看",
    defaults: {
      font_family: "sans",
      font_size_pt: 11,
      line_height: 1.5,
      spacing: "standard",
      accent_color: "#171717",
    },
  },
  {
    id: "compact-single",
    entryLayout: "inline",
    category: "compact",
    badge: "信息高密",
    name: "紧凑单栏",
    portrait: { side: "left", width: 60, height: 72, shape: "rectangle" },
    tagline: "蓝色标题条，单位与岗位同行",
    scenario: "工作或项目条目较多",
    defaults: {
      font_family: "sans",
      font_size_pt: 10,
      line_height: 1.4,
      spacing: "compact",
      accent_color: "#1e3a5f",
    },
  },
  {
    id: "chinese-letter",
    category: "letter",
    badge: "舒展阅读",
    name: "中文书简",
    portrait: { side: "right", width: 72, height: 72, shape: "circle" },
    tagline: "宋体正文，居中页眉",
    scenario: "重视连续中文阅读体验",
    defaults: {
      font_family: "serif",
      font_size_pt: 11,
      line_height: 1.65,
      spacing: "relaxed",
      accent_color: "#1f4d3a",
    },
  },
  {
    id: "billryan-zh",
    category: "classic",
    badge: "中文技术",
    name: "清简技术",
    tagline: "居中姓名，章节细线与斜体岗位",
    scenario: "技术岗位 · 教育与实习",
    source: {
      name: "billryan/resume · 简体中文",
      url: "https://github.com/billryan/resume/blob/4393ef6bb910f381aee586214abe903269de16b7/resume.cls",
      license: "billryan",
    },
    portrait: { side: "right", width: 66, height: 84, shape: "rectangle" },
    defaults: {
      font_family: "serif",
      font_size_pt: 11,
      line_height: 1.4,
      spacing: "standard",
      accent_color: "#202020",
    },
  },
  {
    id: "modern-cv",
    category: "classic",
    badge: "双行履历",
    name: "现代职场",
    tagline: "标题延伸线，地点和日期分行靠右",
    scenario: "跨城市任职 · 职业进阶",
    source: {
      name: "Paul Tsouchlos · modern-cv",
      url: "https://github.com/ptsouchlos/modern-cv/blob/fd1f6e97890f9b23505515dcc6a6e289ed250d29/src/resume.typ",
      license: "modern-cv",
    },
    entryLayout: "split",
    portrait: { side: "left", width: 72, height: 72, shape: "circle" },
    defaults: {
      font_family: "sans",
      font_size_pt: 11,
      line_height: 1.4,
      spacing: "standard",
      accent_color: "#24578a",
    },
  },
  {
    id: "rendercv-harvard",
    category: "compact",
    badge: "学术单栏",
    name: "学术简章",
    tagline: "章节居中短线，单位与职位同行",
    scenario: "升学申请 · 科研成果",
    source: harvard.source,
    theme: harvard.theme,
    entryLayout: "inline",
    portrait: { side: "right", width: 64, height: 80, shape: "rectangle" },
    defaults: {
      font_family: "serif",
      font_size_pt: 11,
      line_height: 1.4,
      spacing: "standard",
      accent_color: harvard.accent_color,
    },
  },
  {
    id: "rendercv-ink",
    category: "letter",
    badge: "左对齐",
    name: "紫墨书卷",
    tagline: "左对齐大姓名，无分割线的紫色章节",
    scenario: "研究经历 · 长文叙述",
    source: ink.source,
    theme: ink.theme,
    entryLayout: "location-first",
    portrait: { side: "right", width: 76, height: 92, shape: "rectangle" },
    defaults: {
      font_family: "serif",
      font_size_pt: 10,
      line_height: 1.5,
      spacing: "standard",
      accent_color: ink.accent_color,
    },
  },
  {
    id: "rendercv-opal",
    category: "compact",
    badge: "轻量单栏",
    name: "青玉简报",
    tagline: "青绿居中标题，空心圆项目符号",
    scenario: "咨询与运营 · 多段项目",
    source: opal.source,
    theme: opal.theme,
    entryLayout: "inline",
    portrait: { side: "right", width: 68, height: 68, shape: "circle" },
    defaults: {
      font_family: "sans",
      font_size_pt: 10,
      line_height: 1.5,
      spacing: "standard",
      accent_color: opal.accent_color,
    },
  },
];

export function getTemplatePreset(templateId: SupportedTemplateId): ResumeTemplatePreset {
  return (
    RESUME_TEMPLATE_PRESETS.find((preset) => preset.id === templateId) ?? RESUME_TEMPLATE_PRESETS[0]
  );
}

export function resolveEffectiveStyle(
  templateId: SupportedTemplateId,
  overrides: StyleOverrides
): ResumeStyleSettings {
  const defaults = getTemplatePreset(templateId).defaults;
  return {
    font_family: overrides.font_family ?? defaults.font_family,
    font_size_pt: overrides.font_size_pt ?? defaults.font_size_pt,
    line_height: overrides.line_height ?? defaults.line_height,
    spacing: overrides.spacing ?? defaults.spacing,
    accent_color: overrides.accent_color ?? defaults.accent_color,
  };
}

export function hasStyleOverrides(overrides?: StyleOverrides | null): boolean {
  if (!overrides) return false;
  return Object.values(overrides).some((value) => value !== undefined && value !== null);
}

export const FICTIONAL_SAMPLE_RESUME: LocalResumeDocument = {
  id: "sample-preview",
  contract_version: CVORY_CONTRACT_VERSION,
  title: "林叙白 · 全栈开发工程师（示例）",
  template_id: "classic-single",
  version: 1,
  updated_at: "2026-11-26T00:00:00.000Z",
  content: {
    basics: {
      full_name: "林叙白",
      phone: "138-0000-0192",
      email: "linxubai.sample@example.com",
      avatar_url: "/templates/sample-portrait.jpg",
      avatar_alignment: "template",
      gender: "男",
      age: "25",
      location: "上海",
      wechat: "linxubai_dev",
      github: "github.com/linxubai-sample",
      website: "",
      degree: "本科",
      work_years: "3年",
      expected_salary: "",
      job_status: "在职-月内到岗",
      target_role: "全栈开发工程师",
      expected_city: "上海",
      custom_fields: [],
    },
    style_overrides: {},
    sections: [
      {
        id: "sample-work",
        type: "work",
        title: "工作经历",
        visible: true,
        rich_text_html: "",
        items: [
          {
            id: "sample-work-1",
            title: "云序科技有限公司",
            subtitle: "全栈开发工程师",
            start_month: "2023-03",
            end_month: "",
            is_current: true,
            location: "上海",
            link: "",
            content_html:
              "<ul><li><strong>协同编辑：</strong>负责在线文档工作台，设计版本冲突处理和本地草稿恢复流程，支持用户跨设备继续编辑。</li><li><strong>导出服务：</strong>用 Playwright 复用编辑器的排版组件，统一中文字体、图片加载与分页检测，覆盖 30 组长短文档回归样例。</li></ul>",
          },
          {
            id: "sample-work-2",
            title: "青禾数字工作室",
            subtitle: "前端开发工程师",
            start_month: "2022-07",
            end_month: "2023-02",
            is_current: false,
            location: "杭州",
            link: "",
            content_html:
              "<ul><li>参与企业知识库的搜索与阅读体验改版，提取 12 个通用组件，补充键盘操作和窄屏布局。</li><li>将全文检索与标签筛选条件同步到页面地址，支持用户分享检索结果并恢复浏览位置。</li></ul>",
          },
        ],
      },
      {
        id: "sample-projects",
        type: "projects",
        title: "项目经历",
        visible: true,
        rich_text_html: "",
        items: [
          {
            id: "sample-proj-1",
            title: "多端简历制作工具",
            subtitle: "核心作者",
            start_month: "2025-01",
            end_month: "2025-11",
            is_current: false,
            location: "",
            link: "",
            content_html:
              "<p><strong>职责：</strong>从访谈、原型到上线独立完成简历编辑工具。把一份结构化数据映射到三套模板，用户无需重复录入即可比较不同岗位的投递版本。</p><p><strong>交付：</strong>接入文件导入、头像处理与只读分享，建立导出文件的自动化内容校验。</p>",
          },
          {
            id: "sample-proj-2",
            title: "城市阅读地图",
            subtitle: "前端负责人",
            start_month: "2023-08",
            end_month: "2024-02",
            is_current: false,
            location: "",
            link: "",
            content_html:
              "<p>为读者设计按距离、开放时间和无障碍设施筛选书店的地图。通过分区加载与离线缓存，将首屏请求从 18 个减少到 6 个，支持弱网下查看已收藏的路线。</p>",
          },
        ],
      },
      {
        id: "sample-edu",
        type: "education",
        title: "教育经历",
        visible: true,
        rich_text_html: "",
        items: [
          {
            id: "sample-edu-1",
            title: "华东理工大学",
            subtitle: "软件工程 · 本科",
            start_month: "2018-09",
            end_month: "2022-06",
            is_current: false,
            location: "上海",
            link: "",
            content_html: "<p>主修数据结构、操作系统与分布式系统，连续两年获校级二等奖学金。</p>",
          },
        ],
      },
      {
        id: "sample-skills",
        type: "skills",
        title: "专业技能",
        visible: true,
        items: [],
        rich_text_html:
          "<ul><li><strong>前端栈：</strong>TypeScript、React、Next.js、Tailwind CSS、Radix UI、Tiptap，熟悉复杂表单和富文本编辑。</li><li><strong>后端与工程：</strong>Node.js、NestJS、PostgreSQL、Redis、Playwright、Docker。</li><li><strong>协作与交付：</strong>熟悉需求拆解、接口设计、自动化测试与线上问题定位。</li></ul>",
      },
    ],
  },
};

export const STARTER_RESUME_MARKDOWN = `# 林叙白
138-0000-0192 | linxubai.sample@example.com | 意向岗位：全栈开发工程师 | 上海 | github.com/linxubai-sample

## 个人优势
- 3 年以上全栈开发经验，主导多端 Web 应用设计与落地，兼顾交互体验与服务稳定性。

## 工作经历
### 云序科技有限公司 | 全栈开发工程师 | 2023-03 - 至今
- 主导在线文档平台架构升级，基于 **FastAPI + PostgreSQL JSONB** 与版本号乐观锁实现自动保存与多端续写。
- <strong>导出服务：</strong>用 Playwright 复用编辑器的排版组件，统一中文字体、图片加载与分页检测，覆盖 30 组长短文档回归样例。

## 项目经历
### 多端简历制作工具 | 核心作者 | 2025-01 - 2025-11
- 支持动态自定义模块、头像上传压缩、Markdown 互转与在线只读分享，5 分钟内完成简历排版与导出。

## 教育经历
### 华东理工大学 | 软件工程 · 本科 | 2018-09 - 2022-06
- 主修数据结构、操作系统与分布式系统，连续两年获校级二等奖学金。

## 专业技能
- **前端开发：**TypeScript、React、Next.js、Tailwind CSS、Radix UI
- **后端与部署：**Python FastAPI、PostgreSQL、Redis、Playwright、Docker
`;
