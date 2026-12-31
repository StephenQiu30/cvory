import { readOnly } from "./mode.js";

const el = (id) => document.getElementById(id);
if (readOnly) {
  document.querySelector("header span").textContent = "只读核对";
  document.title = "简序 · BOSS 只读核对";
}
const outcomes = {
  cleared: "选择和条件已清除。保留本机防重记录。",
  imported:
    "已在本次浏览器会话中启用条件。请打开一个 BOSS 职位，点击扩展核对。",
  pinned: "已选定此岗，30 分钟内请打开对应会话，点击扩展核对附件。未发送消息。",
  opened: "页面提示已开聊。请在对应会话核对接收条件和平台附件。",
  checkChat: "请在对应会话重新打开扩展，核对收件方和附件。",
  requested: "页面显示已申请发送，请等待对方确认。尚未核实附件已发。",
  file: "出现同名的本人附件卡片。请核对原会话，文件版本及送达尚未独立核实。",
  unknown: "结果未知。请在原会话核实，已阻止重复操作。",
};
const actions = {
  import: "使用这组条件",
  open: "确认并立即沟通",
  continue: "进入已有会话",
  confirm: "确认递交所示附件",
  accept: "同意索要并递交所示附件",
  pin: readOnly ? "仅在本机选定此岗" : "仅选定，去已有会话",
  request: "申请发送所示附件",
};
const fields = {
  roles: "职位",
  skills: "技能",
  cities: "城市",
  minimum: "最低月薪（K）",
  blocked: "屏蔽",
  exclude: "排除",
  prefer: "偏好",
};
const join = (...parts) => parts.filter(Boolean).join(" · ");
function show({ error, view: v, result, token }) {
  el("heading").textContent = error
    ? "已暂停"
    : result
      ? "操作结果"
      : v.action === "import"
        ? "从简序读取筛选条件"
        : v.role || "核对当前岗位";
  el("target").textContent = v
    ? [
        join(v.company, v.person, v.city, v.salary),
        v.file,
        v.account && "当前账号 · " + v.account,
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  el("details").textContent = v?.rules
    ? Object.keys(fields)
        .filter((k) => v.rules[k])
        .map((k) => fields[k] + " · " + v.rules[k])
        .join("\n") || "无筛选限制，仅核对当前岗位。"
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
    notice = "仅在本次浏览器会话中保留。更新条件后需要重新选择岗位。";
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
  else if (v?.file)
    notice =
      "仅操作 BOSS 上显示的这份文件。请先核对版本，申请获同意后可能自动递交。";
  el("notice").textContent = notice || "";
  el("action").hidden = !token;
  el("pin").hidden = !token || !v?.matched || v.action === "pin";
  if (token) {
    el("action").textContent = actions[v.action];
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
