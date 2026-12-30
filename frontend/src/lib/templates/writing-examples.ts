import { stripHtmlToText, type ResumeSectionType } from "@/lib/contract/contract";

export type ExampleRoleFilter = "all" | "general" | "frontend" | "backend" | "product" | "campus";

export interface WritingExampleItem {
  readonly id: string;
  readonly sectionTypes: readonly ResumeSectionType[];
  readonly role: Exclude<ExampleRoleFilter, "all">;
  readonly roleLabel: string;
  readonly summary: string;
  readonly html: string;
}

export const EXAMPLE_ROLE_FILTERS: readonly {
  readonly value: ExampleRoleFilter;
  readonly label: string;
}[] = [
  { value: "all", label: "全部" },
  { value: "general", label: "通用" },
  { value: "frontend", label: "前端" },
  { value: "backend", label: "后端" },
  { value: "product", label: "产品运营" },
  { value: "campus", label: "校招实习" },
];

export const WRITING_EXAMPLES: readonly WritingExampleItem[] = [
  {
    id: "work-arch-upgrade",
    sectionTypes: ["work"],
    role: "backend",
    roleLabel: "后端",
    summary: "缩短交易查询时间",
    html: "<ul><li>重构交易查询接口，引入多级缓存和异步队列，将接口 P99 耗时从 <strong>420ms 降至 85ms</strong>，高峰期保持 <strong>99.99%</strong> 可用性。</li></ul>",
  },
  {
    id: "work-frontend-perf",
    sectionTypes: ["work"],
    role: "frontend",
    roleLabel: "前端",
    summary: "加快工作台加载",
    html: "<ul><li>将非首屏路由改为按需加载，并压缩静态资源，使工作台的 LCP 从 <strong>2.8s 缩短至 1.2s</strong>，CI 构建耗时下降 <strong>40%</strong>。</li></ul>",
  },
  {
    id: "work-product-growth",
    sectionTypes: ["work"],
    role: "product",
    roleLabel: "产品运营",
    summary: "提高首次导出率",
    html: "<ul><li>分析新用户的操作记录后，简化了从预览到导出的步骤，首次导出率提升 <strong>18%</strong>。</li></ul>",
  },
  {
    id: "work-campus-intern",
    sectionTypes: ["work", "campus"],
    role: "campus",
    roleLabel: "校招实习",
    summary: "自动生成周报",
    html: "<ul><li>开发并测试内部工具的 6 个模块，将周报汇总和导出时间从 <strong>20 分钟缩短至 10 秒内</strong>。</li></ul>",
  },
  {
    id: "proj-star-system",
    sectionTypes: ["projects", "portfolio"],
    role: "general",
    roleLabel: "通用",
    summary: "解决多人编辑冲突",
    html: "<ul><li>为避免多人编辑时互相覆盖，在保存前检查文档是否已被修改，并提供实时预览。项目交付周期缩短了 <strong>50%</strong>。</li></ul>",
  },
  {
    id: "proj-fe-component",
    sectionTypes: ["projects"],
    role: "frontend",
    roleLabel: "前端",
    summary: "统一多端组件",
    html: "<ul><li>依据无障碍与响应式设计规范重构基础交互组件体系，统一桌面端与移动端断点及焦点管理，核心视图样式冗余减少 <strong>35%</strong>。</li></ul>",
  },
  {
    id: "edu-course-honor",
    sectionTypes: ["education", "awards"],
    role: "campus",
    roleLabel: "校招实习",
    summary: "成绩与奖学金",
    html: "<ul><li>主修数据结构、操作系统、计算机网络与软件工程（GPA 3.7/4.0，专业前 10%）；连续两学年获校级二等奖学金。</li></ul>",
  },
  {
    id: "research-paper",
    sectionTypes: ["research", "other", "custom"],
    role: "general",
    roleLabel: "通用",
    summary: "实验复现与评测",
    html: "<ul><li>参与实验室课题研究，主导基准数据集清洗、基线复现与自动评测脚本开发，核心指标较基线提升 <strong>4.6%</strong>。</li></ul>",
  },
  {
    id: "skills-eng",
    sectionTypes: ["skills"],
    role: "general",
    roleLabel: "通用",
    summary: "按方向列出技能",
    html: "<ul><li><strong>编程语言：</strong>熟练掌握 TypeScript、Python、SQL，具备扎实的数据结构与算法基础</li><li><strong>前端工程：</strong>熟悉 React、Next.js、Tailwind CSS 与无障碍组件规范</li><li><strong>后端与数据：</strong>熟悉 FastAPI、PostgreSQL、Redis 及 Docker 常规运维部署</li></ul>",
  },
  {
    id: "summary-general",
    sectionTypes: ["summary"],
    role: "general",
    roleLabel: "通用",
    summary: "用项目成果说明专长",
    html: "<p>我有 3 年 Web 应用开发经验，主要负责接口性能优化。曾通过分析慢查询、调整索引和增加缓存，将核心接口的响应时间缩短了 60%。</p>",
  },
];

export function getExamplesForSection(
  sectionType: ResumeSectionType,
  role: ExampleRoleFilter = "all"
): readonly WritingExampleItem[] {
  const bySection = WRITING_EXAMPLES.filter((item) => item.sectionTypes.includes(sectionType));
  const pool = bySection.length > 0 ? bySection : WRITING_EXAMPLES;
  if (role === "all") return pool;
  return pool.filter((item) => item.role === role);
}

export function appendExampleHtml(currentHtml: string, snippetHtml: string): string {
  if (!stripHtmlToText(currentHtml)) {
    return snippetHtml;
  }
  const trimmedCurrent = currentHtml.trim();
  const trimmedSnippet = snippetHtml.trim();
  if (
    trimmedCurrent.endsWith("</ul>") &&
    trimmedSnippet.startsWith("<ul>") &&
    trimmedSnippet.endsWith("</ul>")
  ) {
    const innerItems = trimmedSnippet.slice(4, -5);
    return `${trimmedCurrent.slice(0, -5)}${innerItems}</ul>`;
  }
  return `${trimmedCurrent}${trimmedSnippet}`;
}
