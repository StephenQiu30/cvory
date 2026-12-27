import {
  createDefaultSections,
  createEmptyBasics,
  createEmptyResumeContent,
  getVisibleOptionalFields,
  stripHtmlToText,
  type ResumeContent,
  type ResumeSectionItem,
} from "@/lib/contract/contract";

export type Example = "career" | "graduate";
export const writingSamples = {
  career: {
    heading: "工作经历怎么写？",
    before: "参与工作台改版，提升了用户体验。",
    after: "负责团队协作平台的工作台改版，走访 12 家客户，将高频任务从 5 步缩短至 3 步。",
  },
  graduate: {
    heading: "校园项目怎么写？",
    before: "参与校园无障碍地图项目，负责调研。",
    after: "与 8 位轮椅使用者一起核对校内坡道与电梯，标注 136 个出入口。",
  },
} as const;

const internshipTitle = "实习经历";
const portrait = "/templates/sample-portrait.jpg";
function experience(
  id: string,
  title: string,
  subtitle: string,
  start_month: string,
  end_month: string,
  points: string[],
  location = ""
): ResumeSectionItem {
  return {
    id,
    title,
    subtitle,
    start_month,
    end_month,
    is_current: !end_month,
    content_html: points.length
      ? "<ul>" + points.map((p) => "<li><p>" + p + "</p></li>").join("") + "</ul>"
      : "",
    link: "",
    location,
  };
}
function sample(graduate: boolean): ResumeContent {
  const study = experience(
    "school",
    "南湖大学",
    "工业设计 · 本科",
    graduate ? "2022-09" : "2017-09",
    graduate ? "2026-06" : "2021-06",
    graduate
      ? [
          "专业排名 6 / 90，主修交互设计、用户研究与服务设计。",
          "校级创新实践奖学金，负责设计学院毕业展线上导览。",
        ]
      : [],
    "杭州"
  );
  const jobs = graduate
    ? [
        experience(
          "intern",
          "拾页科技",
          "产品设计实习生",
          "2025-07",
          "2025-10",
          [
            "整理 16 场商户访谈，将常见的对账问题归为 4 类。",
            "和工程师完成订单筛选的交互稿，用真实设备走查 22 个状态。",
          ],
          "杭州"
        ),
      ]
    : [
        experience(
          "lead",
          "拾页科技",
          "高级产品设计师",
          "2024-07",
          "",
          [
            writingSamples.career.after,
            "重构新成员引导流程，通过两轮可用性测试，将首次创建项目的完成率从 62% 提升至 81%。",
            "与研发共建设计系统，沉淀 48 个通用组件，覆盖 6 条业务线。",
          ],
          "杭州"
        ),
        experience(
          "designer",
          "拾页科技",
          "产品设计师",
          "2021-08",
          "2024-06",
          [
            "负责移动端审批和消息中心的交互设计，将分散的待办合并为统一收件箱。",
            "根据 30 份用户访谈记录梳理操作路径，推动批量审批和消息分组上线，人均处理时间缩短 24%。",
          ],
          "杭州"
        ),
      ];
  const projects = graduate
    ? [
        experience("maps", "校园无障碍地图", "设计负责人", "2025-03", "2025-06", [
          writingSamples.graduate.after,
          "组织 3 轮实地测试，调整避开台阶的导航提示，独立完成路线的人数从 4 位增至 7 位。",
        ]),
        experience("library", "自习室预约", "交互设计", "2024-10", "2024-12", [
          "绘制座位余量图，补充排队与取消提醒。在图书馆试点两个楼层。",
        ]),
      ]
    : [
        experience("system", "白堤 · 协作设计系统", "设计负责人", "2025-02", "2025-10", [
          "梳理高频使用场景，统一关键状态和异常反馈，完成从草图到高保真原型的设计。",
          "建立设计与开发双向维护的变更记录，组件交付周期由 5 天缩短至 3 天。",
        ]),
        experience("approval", "轻舟 · 移动审批", "交互设计师", "2023-01", "2023-09", [
          "回看 60 条审批失败记录，发现跨部门加签后的进度最难理解。",
          "重组审批时间线，标明下一位处理人和异常原因。上线后，相关咨询每周减少 18 次。",
        ]),
      ];
  const presets = createDefaultSections();
  const order = graduate
    ? ["education", "projects", "work", "campus", "skills"]
    : ["summary", "work", "projects", "education", "skills"];
  const sections = presets.map((s) => {
    if (s.type === "work")
      return { ...s, title: graduate ? internshipTitle : "工作经历", items: jobs };
    if (s.type === "education") return { ...s, items: [study] };
    if (s.type === "projects") return { ...s, items: projects };
    if (s.type === "campus" && graduate)
      return {
        ...s,
        title: "校园经历",
        visible: true,
        items: [
          experience("club", "设计协会", "工作坊策划", "2023-09", "2024-06", [
            "组织 6 期设计评图，邀请校友为 40 位同学提供作品集修改建议。",
          ]),
        ],
      };
    if (s.type === "summary" && !graduate)
      return {
        ...s,
        visible: true,
        rich_text_html:
          "<p>5 年企业协作产品设计经验，擅长梳理复杂流程并形成易用的功能。负责过从用户研究、交互设计到上线验证的完整流程，长期关注协作效率与设计系统。</p>",
      };
    if (s.type === "skills")
      return {
        ...s,
        rich_text_html:
          "<p>用户研究、交互设计、可用性测试、设计系统</p><p>原型制作、动效设计、HTML 与 CSS</p>",
      };
    return s;
  });
  return {
    basics: {
      ...createEmptyBasics(),
      full_name: graduate ? "陈知行" : "林知夏",
      phone: "138 0000 0000",
      email: graduate ? "zhixing@example.com" : "zhixia@example.com",
      avatar_url: portrait,
      location: "杭州",
      website: graduate ? "zhixing.example.com" : "zhixia.example.com",
      target_role: "产品设计师",
    },
    style_overrides: {},
    sections: [
      ...order.map((t) => sections.find((s) => s.type === t)!),
      ...sections.filter((s) => !order.includes(s.type)),
    ],
  };
}
export const samples = { career: sample(false), graduate: sample(true) };

/** A starter contributes only the structure. Never seed personal drafts with sample values or IDs. */
export function blankResume(kind: Example = "career"): ResumeContent {
  const blank = createEmptyResumeContent();
  if (kind === "career") return blank;
  return {
    ...blank,
    sections: samples.graduate.sections.map(({ type, title, visible }) => ({
      ...blank.sections.find((section) => section.type === type)!,
      title,
      visible,
    })),
  };
}

/** Project sample copy onto a pristine outline, respecting visibility, order and typography. */
export function emptyPaperExample(content: ResumeContent): ResumeContent | undefined {
  const { basics, sections } = content;
  if (
    basics.custom_fields.length ||
    Object.entries(basics).some(
      ([key, value]) => key !== "avatar_alignment" && typeof value === "string" && value.trim()
    ) ||
    sections.some((s) => s.items.length || stripHtmlToText(s.rich_text_html))
  )
    return;
  // Hiding, moving or restoring the first section must not swap the example person.
  const sample = sections.some((s) => s.type === "work" && s.title === internshipTitle)
    ? samples.graduate
    : samples.career;
  return {
    basics: {
      ...sample.basics,
      avatar_alignment: basics.avatar_alignment,
      visible_optional_fields: getVisibleOptionalFields(basics),
    },
    style_overrides: content.style_overrides,
    sections: sections
      .filter((s) => s.visible)
      .map((section) => {
        const example = sample.sections.find((s) => s.type === section.type);
        return {
          ...section,
          items: example?.items ?? [],
          rich_text_html: example?.rich_text_html ?? "",
        };
      }),
  };
}

/** Personal drafts need an embeddable photo. Public template paths cannot be sent to the renderer. */
export async function editableSample(kind: Example) {
  const content = structuredClone(samples[kind]);
  const response = await fetch(portrait);
  if (!response.ok) throw new Error("示例照暂时无法载入");
  const blob = await response.blob();
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return { ...content, basics: { ...content.basics, avatar_url: url } };
}
