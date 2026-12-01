import { stripHtmlToText, type ResumeSectionType } from "@/lib/contract/contract";

export type ExampleRoleFilter = "all" | "general" | "frontend" | "backend" | "product" | "campus";

export interface WritingExampleItem {
  readonly id: string;
  readonly sectionTypes: readonly ResumeSectionType[];
  readonly role: Exclude<ExampleRoleFilter, "all">;
  readonly roleLabel: string;
  readonly summary: string;
  readonly text: string;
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
    summary: "核心链路优化 · 量化响应与稳定性",
    text: "主导核心交易查询链路重构，通过引入多级缓存与异步队列削峰，将接口 P99 耗时从 420ms 降至 85ms，大促期间服务可用性保持 99.99%。",
    html: "<ul><li>主导核心交易查询链路重构，引入多级缓存与异步削峰策略，将接口 P99 耗时从 <strong>420ms 降至 85ms</strong>，高峰期保持 <strong>99.99%</strong> 可用性。</li></ul>",
  },
  {
    id: "work-frontend-perf",
    sectionTypes: ["work"],
    role: "frontend",
    roleLabel: "前端",
    summary: "页面性能与工程化 · LCP 与包体积",
    text: "负责工作台前端性能专项治理，拆分首屏非关键路由并优化图片与字体资源加载，使核心页面 LCP 从 2.8s 缩短至 1.2s，构建耗时下降 40%。",
    html: "<ul><li>负责核心工作台性能专项治理，实施路由懒加载与资源压缩策略，使页面 LCP 从 <strong>2.8s 缩短至 1.2s</strong>，CI 构建耗时下降 <strong>40%</strong>。</li></ul>",
  },
  {
    id: "work-product-growth",
    sectionTypes: ["work"],
    role: "product",
    roleLabel: "产品运营",
    summary: "转化漏斗改版 · 留存与转化率",
    text: "围绕新用户首日流失节点重新梳理引导流程，结合埋点分析优化模板预览与一键套用路径，使注册到首次导出转化率提升 18%。",
    html: "<ul><li>基于漏斗埋点定位新用户流失节点并重构首日引导路径，优化从预览到导出的操作步长，推动核心转化率提升 <strong>18%</strong>。</li></ul>",
  },
  {
    id: "work-campus-intern",
    sectionTypes: ["work", "campus"],
    role: "campus",
    roleLabel: "校招实习",
    summary: "实习快速交付 · 独立承担需求",
    text: "在团队内部工具迭代中独立承担前后端需求开发与单测补全，累计交付 6 个功能模块，并将常见报表导出耗时由人工 20 分钟缩短为一键 10 秒生成。",
    html: "<ul><li>独立承担部门内部提效工具 6 个功能模块的研发与自动化测试，将周报汇总与导出由人工 <strong>20 分钟缩短至 10 秒内</strong>。</li></ul>",
  },
  {
    id: "proj-star-system",
    sectionTypes: ["projects", "portfolio"],
    role: "general",
    roleLabel: "通用",
    summary: "STAR 项目模板 · 场景/方案/结果",
    text: "针对人工协作流程繁琐、状态易冲突的问题，设计并落地支持版本乐观锁与实时预览的工作台，将单次任务处理效率提升 50% 以上。",
    html: "<ul><li><strong>背景与目标：</strong>解决人工协作信息分散与覆盖冲突问题；<strong>核心方案：</strong>设计带乐观锁校验的自动保存与实时预览链路；<strong>量化结果：</strong>交付周期缩短 <strong>50%</strong>。</li></ul>",
  },
  {
    id: "proj-fe-component",
    sectionTypes: ["projects"],
    role: "frontend",
    roleLabel: "前端",
    summary: "可访问性与多端适配",
    text: "基于无障碍标准搭建统一表单与弹窗组件规范，统一桌面与移动端交互断点和键盘焦点流转，减少 35% 重复样式代码。",
    html: "<ul><li>依据无障碍与响应式设计规范重构基础交互组件体系，统一桌面端与移动端断点及焦点管理，核心视图样式冗余减少 <strong>35%</strong>。</li></ul>",
  },
  {
    id: "edu-course-honor",
    sectionTypes: ["education", "awards"],
    role: "campus",
    roleLabel: "校招实习",
    summary: "GPA、核心课程与竞赛成果",
    text: "主修数据结构、操作系统、计算机网络与软件工程，专业前 10%；获校级二等奖学金及省级程序设计竞赛二等奖。",
    html: "<ul><li>主修数据结构、操作系统、计算机网络与软件工程（GPA 3.7/4.0，专业前 10%）；连续两学年获校级二等奖学金。</li></ul>",
  },
  {
    id: "research-paper",
    sectionTypes: ["research", "other", "custom"],
    role: "general",
    roleLabel: "通用",
    summary: "科研课题与实验复现",
    text: "参与实验室检索增强课题研究，完成对比基线复现与消融实验评测管线搭建，在标准测试集上将准确率提升 4.6%。",
    html: "<ul><li>参与实验室课题研究，主导基准数据集清洗、基线复现与自动评测脚本开发，核心指标较基线提升 <strong>4.6%</strong>。</li></ul>",
  },
  {
    id: "skills-eng",
    sectionTypes: ["skills"],
    role: "general",
    roleLabel: "通用",
    summary: "分层分组表达熟练度",
    text: "前端开发：熟练掌握 TypeScript、React、Next.js 与现代 CSS 排版；后端与工程：熟悉 Python FastAPI、PostgreSQL、Redis 与容器化部署。",
    html: "<ul><li><strong>编程语言：</strong>熟练掌握 TypeScript、Python、SQL，具备扎实的数据结构与算法基础</li><li><strong>前端工程：</strong>熟悉 React、Next.js、Tailwind CSS 与无障碍组件规范</li><li><strong>后端与数据：</strong>熟悉 FastAPI、PostgreSQL、Redis 及 Docker 常规运维部署</li></ul>",
  },
  {
    id: "summary-general",
    sectionTypes: ["summary"],
    role: "general",
    roleLabel: "通用",
    summary: "岗位定位 + 核心优势 + 代表产出",
    text: "3 年研发工程经验，熟悉高可用 Web 应用全链路设计与落地。擅长拆解复杂业务需求并推动稳定交付，曾主导核心模块重构使系统响应提速 60%。",
    html: "<p>具备扎实的工程基础与全链路问题定位能力，擅长在清晰边界下快速交付可验证方案。曾主导核心业务系统改造，推动响应耗时降低 60% 并建立完整自动化回归校验。</p>",
  },
];

export function getExamplesForSection(
  sectionType: ResumeSectionType,
  role: ExampleRoleFilter = "all"
): readonly WritingExampleItem[] {
  const bySection = WRITING_EXAMPLES.filter((item) => item.sectionTypes.includes(sectionType));
  const pool = bySection.length > 0 ? bySection : WRITING_EXAMPLES;
  if (role === "all") return pool;
  const filtered = pool.filter((item) => item.role === role);
  return filtered.length > 0 ? filtered : pool;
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
