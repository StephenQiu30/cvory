import { isRichTextOnlySection, type ResumeSection } from "@/lib/contract/contract";
import type { Selection } from "./authoring";

export type PageAction = NonNullable<API.AgentCandidate["action"]>;
export type AssistantCommand =
  | { type: "locate"; target: Selection }
  | { type: "action"; action: PageAction | "tailor" | "evidence" | "add" }
  | { type: "message"; message: string }
  | { type: "request"; text: string };

const shortcuts = new Map<string, PageAction | "tailor" | "evidence" | "add">([
  ["预览", "preview"],
  ["预览简历", "preview"],
  ["整页预览", "preview"],
  ["排版", "style"],
  ["字号调大", "font_larger"],
  ["字号调小", "font_smaller"],
  ["调大字号", "font_larger"],
  ["调小字号", "font_smaller"],
  ["行距调大", "lines_wider"],
  ["行距调小", "lines_closer"],
  ["调大行距", "lines_wider"],
  ["调小行距", "lines_closer"],
  ["整稿排版", "style"],
  ["调整排版", "style"],
  ["模板", "trial"],
  ["试换模板", "trial"],
  ["换模板", "trial"],
  ["一页试排", "fit"],
  ["压缩到一页", "fit"],
  ["校对", "proof"],
  ["检查简历", "proof"],
  ["继续填写", "edit"],
  ["返回编辑", "edit"],
  ["正文", "body"],
  ["下一处", "next"],
  ["下一步", "next"],
  ["添加章节", "add"],
  ["新增章节", "add"],
  ["针对岗位共写", "tailor"],
  ["岗位共写", "tailor"],
  ["改写", "rewrite"],
  ["优化", "rewrite"],
  ["润色", "rewrite"],
  ["star改写", "rewrite"],
  ["核对经历", "evidence"],
  ["面试", "interview"],
  ["模拟面试", "interview"],
  ["面试问题", "interview"],
  ["出面试题", "interview"],
  ["工作", "work"],
  ["工作经历", "work"],
  ["项目", "projects"],
  ["项目经历", "projects"],
  ["教育", "education"],
  ["教育经历", "education"],
  ["学校", "education"],
  ["技能", "skills"],
  ["专业技能", "skills"],
  ["自我评价", "summary"],
  ["个人简介", "summary"],
  ["校园经历", "campus"],
  ["获奖经历", "awards"],
  ["作品集", "portfolio"],
]);

const basics = new Map([
  ["基本信息", "full_name"],
  ["个人信息", "full_name"],
  ["姓名", "full_name"],
  ["电话", "phone"],
  ["手机", "phone"],
  ["联系方式", "phone"],
  ["邮箱", "email"],
  ["求职意向", "target_role"],
  ["期望岗位", "target_role"],
  ["期望城市", "expected_city"],
]);

const entryFields = [
  { names: ["部门名称", "部门"], field: "department", type: "work" },
  { names: ["公司名称", "公司"], field: "title", type: "work" },
  { names: ["岗位名称", "岗位", "职位"], field: "subtitle", type: "work" },
  { names: ["学校名称", "学校"], field: "title", type: "education" },
  { names: ["专业与学历", "专业", "学历"], field: "subtitle", type: "education" },
  { names: ["项目名称"], field: "title", type: "projects" },
  { names: ["项目角色", "角色"], field: "subtitle", type: "projects" },
  { names: ["开始月份", "开始时间"], field: "start_month" },
  { names: ["结束月份", "结束时间"], field: "end_month" },
  { names: ["城市", "地点"], field: "location" },
  { names: ["相关链接", "链接"], field: "link" },
  { names: ["描述", "正文", "内容", "成果"], field: "body" },
] as const;

type EntryField = (typeof entryFields)[number];

export function locateSection(
  section: ResumeSection,
  index?: number,
  requested?: EntryField
): AssistantCommand {
  const item = section.items[index ?? 0];
  if (!section.visible || (index !== undefined && (index < 0 || !item)))
    return { type: "message", message: "没有找到这条经历，请检查序号。" };
  if (requested) {
    const rich = isRichTextOnlySection(section.type);
    if (
      ("type" in requested && requested.type !== section.type) ||
      (rich ? requested.field !== "body" : !item) ||
      (requested.field === "end_month" && item?.is_current)
    ) {
      return { type: "message", message: "这条经历没有可用的目标字段，请核对章节和填写内容。" };
    }
  }
  return {
    type: "locate",
    target: {
      sectionId: section.id,
      itemId: item?.id,
      field: requested?.field ?? (isRichTextOnlySection(section.type) ? "body" : "title"),
    },
  };
}

export function locateByType(
  sections: readonly ResumeSection[],
  type: string,
  index?: number,
  requested?: EntryField
): AssistantCommand {
  const matches = sections.filter((s) => s.visible && s.type === type);
  if (matches.length !== 1)
    return {
      type: "message",
      message: matches.length
        ? "有多个同类章节，请从章节列表中选择。"
        : "当前稿未显示这个章节，可从「添加章节」中选择。",
    };
  return locateSection(matches[0], index, requested);
}

// Exact shortcuts are the same as a click. Everything else needs an explicit
// preview and confirmation before it can be sent to Pi.
export function editorCommand(
  request: string,
  sections: readonly ResumeSection[],
  current?: ResumeSection
): AssistantCommand {
  const text = request.trim();
  const name = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/gu, "")
    .replace(/[。.!！?？]+$/u, "")
    .replace(
      /^(?:请)?(?:帮我|带我|我想)?(?:去)?(?:跳转到|切换到|跳到|定位到|定位|打开|到|填写|编辑|看看|查看)?/u,
      ""
    );
  if (/删除|移除|清空|投递|发送|发给|分享|发布|提交|覆盖|https?:|执行代码/u.test(text))
    return {
      type: "message",
      message: "助手只能在编辑器中定位、预览和提供写作建议。没有执行这项操作。",
    };
  if (
    /^(?:(?:你好|您好|hi|hello)[,!]?)?(?:帮助|怎么用|你(?:可以|能)(?:帮我)?做什么|有哪些功能)?$/u.test(
      name
    ) &&
    name
  )
    return {
      type: "message",
      message:
        "我可以帮你定位章节、调整排版。选中经历正文后，试试「根据 JD 优化这句」「核对经历」或「模拟面试」。",
    };
  if (/^(?:确认|直接)?(?:采纳|应用|替换)(?:这条|这个|当前)?(?:建议|结果|选段|原文)?$/u.test(name))
    return {
      type: "message",
      message: "输入指令不会改稿。核对后可点击建议下方的替换按钮。没有替换按钮时，建议仅供参考。",
    };
  if (
    /(?:不要|不想|别再|别去|别打开|取消操作)/u.test(name) ||
    /(?:工作经历|项目经历|教育经历|专业技能|排版|预览|校对|部门|邮箱|电话)(?:、|和|以及|再|同时|然后|并且)/u.test(
      name
    )
  ) {
    return { type: "message", message: "请一次指定一个要打开的位置，没有执行页面操作。" };
  }
  const field = basics.get(name);
  if (field) return { type: "locate", target: { sectionId: "basics", field } };
  if (
    /^(?:按|根据|对照|针对|结合)(?:这份|这个)?(?:jd|岗位(?:要求|描述)?)(?:来)?(?:改写|优化|润色|共写)(?:一下)?(?:选段|这句|这段|当前段落)?(?:话|经历|内容)?$/u.test(
      name
    )
  )
    return { type: "action", action: "tailor" };
  // Keep ordinal and field constraints on the browser side. Never turn a
  // partially understood "second …" into an unqualified jump to the first.
  if (
    /^(?:用star|按star)?(?:润色|改写|优化|精简)(?:一下)?(?:选中的?)?(?:这句|这一句|本段|这一段|这段|文字|选段|当前段落|选中)(?:话|文字|经历|内容)?$/u.test(
      name
    ) ||
    /^把?(?:这段|这句|选中|选段)(?:的)?(?:话|文字|经历|内容)?(?:写得更?(?:精炼|简洁|简短)(?:一些|些)?|改成star格式)$/u.test(
      name
    )
  ) {
    return { type: "action", action: "rewrite" };
  }
  if (
    /^(?:核对|核实|检查)(?:一下)?(?:选段|这段经历|这句话|事实)$|^这段经历(?:有哪些地方|哪里|有什么)(?:需要|要)核实$/u.test(
      name
    )
  )
    return { type: "action", action: "evidence" };
  if (
    /^(?:针对|根据)(?:这段经历|选段)(?:模拟面试,?问我一个问题|模拟面试|出一道面试题)$/u.test(name)
  )
    return { type: "action", action: "interview" };
  const ordinal = /第([一二三四五六七八九十]|\d+)(?:条|段|个|份)/u.exec(name);
  const number = ordinal?.[1];
  const index = number
    ? (/^\d+$/u.test(number) ? Number(number) : "一二三四五六七八九十".indexOf(number) + 1) - 1
    : undefined;
  const remaining = ordinal ? name.replace(ordinal[0], "") : name;
  const requested = entryFields.find(({ names }) =>
    names.some((label) => remaining.endsWith(label) && (remaining !== label || !!ordinal))
  );
  const fieldName = requested?.names.find((label) => remaining.endsWith(label));
  const chapter = (fieldName ? remaining.slice(0, -fieldName.length) : remaining).replace(
    /(?:中的|里的|的)$/u,
    ""
  );
  const ambiguous = {
    type: "message",
    message: "请指定一个可见章节、条目序号和字段，例如「第二条工作经历的部门」。",
  } as const;
  if (remaining.includes("第") && /第[零一二三四五六七八九十百两\d]+/u.test(remaining))
    return ambiguous;
  const titles = sections.filter(
    (s) => s.visible && s.title.normalize("NFKC").toLowerCase().replace(/\s+/gu, "") === chapter
  );
  if (titles.length > 1) return { type: "message", message: "有同名章节，请从章节列表中选择。" };
  if (requested && !ordinal && (titles[0]?.items.length ?? 0) > 1) return ambiguous;
  if (titles.length) return locateSection(titles[0], index, requested);
  if (ordinal && current && !chapter) return locateSection(current, index, requested);
  const action = shortcuts.get(
    chapter.replace(/^把?(字号|行距)(调大|调小)(?:一点|一档|一号)?$/u, "$1$2")
  );
  if (action && sections.some((s) => s.type === action)) {
    if (
      requested &&
      !ordinal &&
      sections.some((s) => s.visible && s.type === action && s.items.length > 1)
    )
      return ambiguous;
    return locateByType(sections, action, index, requested);
  }
  if (ordinal || requested) return ambiguous;
  if (!ordinal && action) return { type: "action", action };
  return { type: "request", text };
}
