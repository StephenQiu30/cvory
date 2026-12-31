import {
  compareListing,
  emptyFilters,
  MATCH_VERSION,
  threshold,
} from "./matching.js";
import { inspectPage } from "./page.js";
import { readOnly } from "./mode.js";

const { local, session } = chrome.storage;
const ttl = 30 * 60 * 1000;
async function fingerprint(data) {
  const json = JSON.stringify(data, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : item,
  );
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(json),
  );
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
async function execute(tabId, documentId, command) {
  // In the verification build only allow page reads, independent of popup state.
  if (readOnly && command !== null && command !== "filters")
    return fail("只读核对版不能操作招聘页面。");
  const target = documentId ? { tabId, documentIds: [documentId] } : { tabId };
  const [response] = await chrome.scripting.executeScript({
    target,
    func: inspectPage,
    args: [command],
  });
  if (!response?.result || response.frameId !== 0) throw new Error();
  return { ...response.result, doc: response.documentId };
}
const fail = (error) => ({ error });
async function inspect() {
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  if (!tab?.url) return fail("请在要核对的标签页点击扩展图标。");
  const url = new URL(tab.url);
  const source =
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
    ["http:", "https:"].includes(url.protocol) &&
    /^\/career\/?$/.test(url.pathname);
  if (!source && url.origin !== "https://www.zhipin.com")
    return fail("仅支持本机简序求职准备页与 BOSS 直聘。");
  const { doc, filters, data, error, history } = await execute(
    tab.id,
    null,
    source ? "filters" : null,
  );
  if (error) return fail(error);
  const ref = { tab: tab.id, doc };
  if (source) {
    const parsed = JSON.parse(filters);
    if (
      parsed.version !== MATCH_VERSION ||
      !Object.keys(emptyFilters).every(
        (k) =>
          typeof parsed.rules?.[k] === "string" &&
          parsed.rules[k].length <= 300,
      ) ||
      threshold(parsed.rules.minimum) === undefined
    )
      return fail("筛选条件或版本无效，请更新扩展并核对条件。");
    const rules = Object.fromEntries(
      Object.keys(emptyFilters).map((k) => [k, parsed.rules[k]]),
    );
    return { ref, rules, view: { action: "import", rules } };
  }
  const stored = await session.get(["pin", "rules"]);
  const rules = stored.rules || emptyFilters;
  const who = await fingerprint(data.account);
  let pin = stored.pin;
  const view = {
    account: data.account,
    role: data.role,
    person: data.person,
    company: data.company,
    action: data.action,
  };
  if (data.kind === "job") {
    const verdict = compareListing(data, rules);
    Object.assign(view, {
      city: data.city,
      salary: data.salary,
      matched: verdict.group,
      reasons: verdict.reasons,
      rules,
    });
    if (verdict.group !== "priority")
      return { view: { ...view, action: null } };
    pin = {
      who,
      person: data.person,
      id: data.id,
      company: data.company,
      role: data.role,
    };
  } else {
    if (
      !pin ||
      pin.expires <= Date.now() ||
      pin.who !== who ||
      data.person !== pin.person ||
      data.company !== pin.company ||
      (data.role && data.role !== pin.role) ||
      (data.id && data.id !== pin.id)
    ) {
      return fail(
        "当前账号、招聘方或职位与已选岗位不一致，或选择已过期。请先回到职位详情核对。",
      );
    }
    Object.assign(view, { role: pin.role, file: data.file });
  }
  const key = await fingerprint([who, pin.id, data.kind]);
  if (data.action !== "continue") {
    const previous = (await local.get(key))[key];
    if (previous)
      return {
        ref,
        data,
        pin,
        view: {
          ...view,
          action: data.kind === "job" ? "pin" : null,
          result: previous.result,
          time: previous.time,
        },
      };
  }
  if (history) return fail("会话已有附件或请求，请人工核实，不重复操作。");
  return { ref, view, data, pin, key };
}

async function processMessage(message) {
  if (message.type === "clear") {
    await session.clear();
    return { result: "cleared" };
  }
  const prior = (await session.get("review")).review;
  await session.remove("review");
  const current = await inspect();
  if (current.error || !current.view.action) return current;
  if (readOnly && !current.rules) {
    const { view, data } = current;
    if (data.kind !== "job") return { view: { ...view, action: null } };
    current.view = { ...view, entry: data.action, action: "pin" };
  }
  const digest = await fingerprint(current);
  if (message.type === "preview") {
    const token = crypto.randomUUID();
    await session.set({
      review: { digest, token, expires: Date.now() + 90000 },
    });
    return { view: current.view, token };
  }
  if (
    !prior ||
    prior.token !== message.token ||
    prior.expires <= Date.now() ||
    prior.digest !== digest
  ) {
    return fail("核对已过期或页面已变化，请重新打开扩展。");
  }
  if (current.rules) {
    await session.remove("pin");
    await session.set({ rules: current.rules });
    return { result: "imported" };
  }
  const { data, pin, ref, key } = current;
  if (data.kind === "job")
    await session.set({ pin: { ...pin, expires: Date.now() + ttl } });
  if (
    (message.type === "pin" || current.view.action === "pin") &&
    data.kind === "job"
  )
    return { result: "pinned" };
  if (message.type !== "act") return fail("无效操作");
  // A navigation or service worker termination can interrupt the reply. Reserve before clicking.
  const reserved = data.action !== "continue";
  const time = Date.now();
  if (reserved) await local.set({ [key]: { time, result: "unknown" } });
  let reply;
  try {
    reply = await execute(ref.tab, ref.doc, data);
  } catch {
    return { result: reserved ? "unknown" : "checkChat" };
  }
  if (reply.error) {
    // Only explicit refusals before the first click can release a reservation.
    if (reserved) await local.remove(key);
    return fail(reply.error);
  }
  if (reserved) await local.set({ [key]: { time, result: reply.result } });
  return { result: reserved ? reply.result : "checkChat" };
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    sender.id !== chrome.runtime.id ||
    sender.url !== chrome.runtime.getURL("popup.html") ||
    !["preview", "clear", "pin", "act"].includes(message?.type)
  )
    return false;
  navigator.locks
    .request("boss-single", () => processMessage(message))
    .then(respond, () => {
      respond(
        fail(
          "无法确认当前标签页或执行结果。若已点击，请在原会话核实，勿重复发送。",
        ),
      );
    });
  return true;
});
