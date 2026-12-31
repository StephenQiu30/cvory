import { filterSummary, MATCH_VERSION } from "./matching.js";
import { readOnly } from "./mode.js";

const el = (id) => document.getElementById(id);
if (readOnly) {
  document.querySelector("header span").textContent = "只读核对";
  document.title = "简序 · BOSS 只读核对";
}
const outcomes = {
  cleared: "暂存、选择和条件已清除。保留本机防重记录。",
  collected: "已暂存岗位摘要。请在 30 分钟内回到原简序页，点击扩展带回核对。",
  transferred: "摘要已交给本页。请在简序核对后加入候选，未投递。",
  paired: "已在本机记录你核对的版本。未发送，不能证明两个文件内容一致。",
  imported:
    "已在本次浏览器会话中启用条件。请打开一个 BOSS 职位，点击扩展核对。",
  pinned: "已选定此岗，30 分钟内请打开对应会话，点击扩展核对附件。未发送消息。",
  opened: "页面提示已开聊。请在对应会话核对接收条件和平台附件。",
  checkChat: "请在对应会话重新打开扩展，核对收件方和附件。",
  requested: "页面显示已申请发送，请等待对方确认。尚未核实附件已发。",
  reviewDialog:
    "出现递交确认框，已停止。请保留弹窗，重新打开扩展核对文件并单独确认。",
  file: "出现同名的本人附件卡片。请核对原会话，文件版本及送达尚未独立核实。",
  unknown: "结果未知。请在原会话核实，已阻止重复操作。",
};
const actions = {
  import: "使用这组条件",
  pair: "我已核对两份文件，仅记录对应关系",
  open: "确认并立即沟通",
  continue: "进入已有会话",
  confirm: "确认递交所示附件",
  accept: "同意索要并递交所示附件",
  pin: readOnly ? "仅在本机选定此岗" : "仅选定，去已有会话",
  request: "申请发送所示附件",
  automatic: "申请并允许对方同意后自动递交",
};
const join = (...parts) => parts.filter(Boolean).join(" · ");
function show({ error, view: v, result, token }) {
  el("heading").textContent = error
    ? "已暂停"
    : result
      ? "操作结果"
      : v.action === "import"
        ? "从简序读取筛选条件"
        : v.cards
          ? "当前视口 · " + v.cards.length + " 个岗位"
          : v.role || "核对当前岗位";
  el("target").textContent = v
    ? [
        join(v.company, v.person, v.city, v.salary),
        v.jobId && "岗位编号 · " + v.jobId,
        v.material &&
          join(
            "对照稿件",
            v.material.title,
            "v" + v.material.version,
            v.material.ref,
          ),
        ...(v.cards || []),
        join(v.file, v.version && "平台版本 " + v.version),
        v.account && "当前账号 · " + v.account,
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  const rules = v?.rules && filterSummary(v.rules);
  el("details").textContent = rules
    ? ["筛选规则 v" + MATCH_VERSION, rules.join("\n") || "未设置条件，当前不限"].join("\n")
    : "";
  let notice = error || outcomes[result];
  if (v?.result)
    notice =
      "已有操作记录 · " +
      new Date(v.time).toLocaleString() +
      "\n" +
      outcomes[v.result];
  else if (v?.matched && v.matched !== "priority")
    notice =
      (v.matched === "check" ? "待核实" : "已排除") +
      " · " +
      v.reasons.join("，");
  else if (v?.action === "import")
    notice = v.discard
      ? "其他页面还有暂存，请先回到原页面或清除暂存。"
      : v.count
        ? "带回后请在本页核对。只含岗位摘要与网页观察，不含会话、账号或附件。"
        : "条件和稿件信息保留 30 分钟。请保持此标签页和核对区域打开。";
  else if (v?.action === "pair")
    notice = "请先人工核对平台附件与简序稿件的内容和版本。此步仅记录对应关系。";
  else if (v?.blocked) notice = v.blocked;
  else if (v?.cards)
    notice = "仅暂存本屏可核对的岗位摘要，不翻页、不发起沟通。";
  else if (readOnly && v?.entry)
    notice = [
      v.reasons.join("，"),
      v.entry === "continue"
        ? "页面显示「继续沟通」。"
        : "页面显示「立即沟通」。",
      "仅记录选择，不点击页面或发送消息。",
    ]
      .filter(Boolean)
      .join("\n");
  else if (readOnly && v?.file)
    notice = "已识别当前会话的附件。未申请、同意或发送简历。";
  else if (v?.action === "open")
    notice =
      "将联系这位招聘方，对方可能看到你的在线简历并收到平台默认招呼。此步不发送附件。";
  else if (v?.action === "continue")
    notice = "将打开这一岗位的会话，不另发问候。";
  else if (v?.action === "request")
    notice = "仅申请接收。若出现递交确认框，将停止并要求单独确认。";
  else if (v?.action === "automatic")
    notice = "对方同意后平台将自动发送这份附件，可能无需再次确认。";
  else if (v?.file)
    notice = "本次可能直接递交平台所示附件。请核对接收方、文件内容及版本。";
  el("notice").textContent = notice || "";
  el("action").hidden = !token || !v?.action || !!v?.discard;
  el("collect").hidden = !token || !v?.collect;
  el("transfer").hidden = !token || !v?.count;
  el("pin").hidden =
    !token || !v?.matched || !["open", "continue"].includes(v.action);
  if (token) {
    el("collect").textContent = "暂存 " + v.collect + " 个岗位摘要";
    el("transfer").textContent = "带回简序核对 · " + v.count + " 条";
    el("collect").onclick = () => send("collect", token);
    el("transfer").onclick = () => send("transfer", token);
    el("action").textContent = actions[v.action] || "";
    el("action").onclick = () => send("act", token);
    el("pin").onclick = () => send("pin", token);
  }
}
async function send(type, token) {
  const buttons = document.querySelectorAll("button");
  buttons.forEach((b) => (b.disabled = true));
  try {
    show(await chrome.runtime.sendMessage({ type, token }));
  } catch {
    show({ error: "无法核实结果，请回到原会话检查。" });
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}
el("clear").onclick = () => send("clear");
send("preview");
