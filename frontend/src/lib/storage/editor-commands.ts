import { isRichTextOnlySection, type ResumeSection } from "@/lib/contract/contract";
import type { Selection } from "./authoring";

export type PageAction = NonNullable<API.AgentCandidate["action"]>;
export type AssistantCommand =
  | { type: "locate"; target: Selection }
  | { type: "action"; action: PageAction | "evidence" | "add" }
  | { type: "message"; message: string }
  | { type: "request"; text: string };

const shortcuts = new Map<string, PageAction | "evidence" | "add">([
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

export function locateSection(section: ResumeSection, index = 0): AssistantCommand {
  const item = section.items[index];
  if (index < 0 || (!item && index > 0))
    return { type: "message", message: "没有找到这条经历，请检查序号。" };
  return {
    type: "locate",
    target: {
      sectionId: section.id,
      itemId: item?.id,
      field: isRichTextOnlySection(section.type) ? "body" : "title",
    },
  };
}

export function locateByType(
  sections: readonly ResumeSection[],
  type: string,
  index = 0
): AssistantCommand {
  const matches = sections.filter((s) => s.visible && s.type === type);
  if (matches.length !== 1)
    return {
      type: "message",
      message: matches.length
        ? "有多个同类章节，请从章节列表中选择。"
        : "当前稿未显示这个章节，可从「添加章节」中选择。",
    };
  return locateSection(matches[0], index);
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
        "我可以帮你定位章节、调整排版。选中经历正文后，试试「改写这段」「核对经历」或「模拟面试」。",
    };
  if (/^(?:确认|直接)?(?:采纳|应用|替换)(?:这条|这个|当前)?(?:建议|结果|选段|原文)?$/u.test(name))
    return {
      type: "message",
      message: "输入指令不会改稿。核对后可点击建议下方的替换按钮。没有替换按钮时，建议仅供参考。",
    };
  const field = basics.get(name);
  if (field) return { type: "locate", target: { sectionId: "basics", field } };
  const ordinal = /第([一二三四五六七八九十]|\d+)(?:条|段|个)/u.exec(name);
  const number = ordinal?.[1];
  const index = number ? (Number(number) || "一二三四五六七八九十".indexOf(number) + 1) - 1 : 0;
  const chapter = ordinal ? name.replace(ordinal[0], "") : name;
  const titles = sections.filter(
    (s) => s.visible && s.title.normalize("NFKC").toLowerCase().replace(/\s+/gu, "") === chapter
  );
  if (titles.length > 1) return { type: "message", message: "有同名章节，请从章节列表中选择。" };
  if (titles.length) return locateSection(titles[0], index);
  if (ordinal && current && !chapter) return locateSection(current, index);
  const action = shortcuts.get(
    chapter.replace(/^把?(字号|行距)(调大|调小)(?:一点|一档|一号)?$/u, "$1$2")
  );
  if (action && sections.some((s) => s.type === action))
    return locateByType(sections, action, index);
  if (!ordinal && action) return { type: "action", action };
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
  if (ordinal)
    return { type: "message", message: "请指定一个可见章节和条目序号，或先选中要改写的文字。" };
  return { type: "request", text };
}
