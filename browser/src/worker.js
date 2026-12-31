import {
  compareListing,
  emptyFilters,
  MATCH_VERSION,
  filterLabels,
  filterIssue,
} from "./matching.js";
import { summary, enqueue, readQueue, localPage } from "./bridge.js";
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
const changed = "核对已过期或页面已变化，请重新打开扩展。";
function localView(payload, url, ref, stored) {
  const parsed = JSON.parse(payload);
  const { rules, material, context } = parsed;
  if (
    parsed.version !== MATCH_VERSION ||
    !/^[a-f0-9-]{36}$/.test(context) ||
    !Object.keys(emptyFilters).every((k) => typeof rules?.[k] === "string") ||
    Object.entries(rules).some(
      ([key, value]) =>
        !Object.hasOwn(filterLabels, key) ||
        typeof value !== "string" ||
        value.length > 300,
    ) ||
    filterIssue(rules)
  )
    return fail("筛选条件或版本无效，请更新扩展并核对条件。");
  if (
    material &&
    (typeof material.title !== "string" ||
      material.title.length > 120 ||
      typeof material.jd !== "string" ||
      !material.jd ||
      material.jd.length > 4000 ||
      !/^[A-Za-z0-9_~-]{1,120}$/.test(material.ref) ||
      !/^[a-f0-9-]{36}$/.test(material.id) ||
      !Number.isSafeInteger(material.version) ||
      material.version < 1)
  )
    return fail("请重新选择对照稿件。");
  const source = { ...ref, origin: url.origin, context, payload };
  const same =
    stored.source?.doc === source.doc &&
    stored.source.tab === ref.tab &&
    stored.source.context === context &&
    stored.source.origin === source.origin;
  const queue = readQueue(stored.queue);
  const transfer = same && queue.length ? queue : [];
  return {
    source,
    rules,
    material,
    transfer,
    view: {
      action: "import",
      rules,
      material,
      count: transfer.length,
      discard: !same && !!queue.length,
    },
  };
}

async function inspect(stored) {
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  if (!tab?.url) return fail("请在要核对的标签页点击扩展图标。");
  const url = new URL(tab.url);
  const localTab =
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
    ["http:", "https:"].includes(url.protocol) &&
    /^\/career\/?$/.test(url.pathname);
  if (!localTab && url.origin !== "https://www.zhipin.com")
    return fail("仅支持本机简序求职准备页与 BOSS 直聘。");
  const { doc, filters, data, error, history } = await execute(
    tab.id,
    null,
    localTab ? "filters" : null,
  );
  if (error) return fail(error);
  const ref = { tab: tab.id, doc };
  if (localTab) return localView(filters, url, ref, stored);
  const { source, material } = stored;
  const who = await fingerprint(
    data.accountId ? ["account", data.accountId] : data.account,
  );
  if (stored.who && stored.who !== who)
    return fail("当前账号与原选择不一致，请清除本次选择后重新核对。");
  const linked =
    source?.payload && source.expires > Date.now() && (await localPage(source));
  const rules = stored.rules || emptyFilters;
  const rows = (
    data.kind === "list" ? data.rows : data.kind === "job" ? [data] : []
  )
    .map(summary)
    .filter(Boolean);
  const view = {
    account: data.account,
    role: data.role,
    person: data.person,
    company: data.company,
    action: data.action,
    material,
  };
  const current = { ref, who, data, view, source };
  const unlinked = "请保持原简序页面展开，重新读取本次筛选条件和材料。";
  if (!linked) view.blocked = unlinked;
  if (linked && rows.length) {
    current.summaries = rows;
    view.collect = rows.length;
  }
  if (data.kind === "list") {
    view.cards = rows.map((r) =>
      [r.company, r.role, r.city, r.salary].filter(Boolean).join(" · "),
    );
    view.action = null;
    if (!rows.length)
      return fail("没有可安全带回的岗位摘要。请检查内容和长度。");
    return current;
  }
  if (!data.accountId || !data.recipientId)
    view.blocked = "缺少唯一账号或招聘方标识，仅供核对。";
  if (data.kind === "job") {
    if (!rows.length)
      return fail("岗位摘要含链接、登录信息或字段过长，仅限本人手工核对。");
    const verdict = compareListing(data, rules);
    Object.assign(view, {
      city: data.city,
      salary: data.salary,
      matched: verdict.group,
      reasons: verdict.reasons,
      rules,
      jobId: data.id,
    });
    if (verdict.group !== "priority") {
      view.action = null;
      return current;
    }
    if (
      material &&
      (material.ref !== data.id ||
        material.role !== data.role ||
        material.company !== data.company ||
        material.jd !== data.jd)
    ) {
      view.blocked = "当前岗位与简序对照稿件的岗位不一致。";
      view.action = null;
      return current;
    }
    current.pin = {
      who,
      account: data.account,
      recipientId: data.recipientId,
      person: data.person,
      id: data.id,
      company: data.company,
      role: data.role,
      summary: rows[0],
    };
  } else {
    const pin = stored.pin;
    if (
      !pin ||
      pin.expires <= Date.now() ||
      pin.who !== who ||
      pin.account !== data.account ||
      (pin.recipientId &&
        data.recipientId &&
        pin.recipientId !== data.recipientId) ||
      data.person !== pin.person ||
      data.company !== pin.company ||
      (data.role && data.role !== pin.role) ||
      (data.id && data.id !== pin.id)
    ) {
      return fail(
        "当前账号、招聘方或职位与已选岗位不一致，或选择已过期。请先回到职位详情核对。",
      );
    }
    current.pin = pin;
    Object.assign(view, {
      role: pin.role,
      file: data.file,
      version: data.version,
      jobId: pin.id,
    });
    if (!pin.recipientId || !data.id)
      view.blocked = "缺少唯一招聘方或岗位编号，同名职位不能据此递交。";
    else if (!data.fileId || !data.version)
      view.blocked = "缺少唯一附件标识或版本，不能仅按文件名递交。";
    else if (data.action === "unclear")
      view.blocked = "无法区分申请与直接递交，不会试点发送。";
    else if (data.action === "accept" && !data.request)
      view.blocked = "无法核对索要记录，请在原会话确认。";
    if (!view.blocked && material) {
      const pair = await fingerprint([
        material,
        who,
        pin.id,
        pin.recipientId,
        data.fileId,
        data.file,
        data.version,
      ]);
      if (stored.pair && stored.pair !== pair)
        view.blocked = "已核对的附件或稿件发生变化，请回到简序重新读取并对照。";
      else if (!stored.pair) {
        view.action = "pair";
        current.pair = pair;
      } else view.paired = true;
    }
  }
  if (!view.blocked && data.action !== "continue") {
    const action =
      data.kind === "job"
        ? "open"
        : data.action === "request"
          ? "request"
          : "send";
    if (!(await localPage(source, { ref: data.id, action })))
      view.blocked =
        "简序中已有相关操作、材料已变化或未能核对状态，请先检查原记录。";
  }
  if (view.blocked) {
    view.entry = data.action;
    view.action = data.kind === "job" ? "pin" : null;
    return current;
  }
  const key = await fingerprint([who, data.id, data.kind]);
  const legacyKey = await fingerprint([
    await fingerprint(data.account),
    data.id,
    data.kind,
  ]);
  const binding =
    data.kind === "chat"
      ? await fingerprint([
          ref,
          who,
          data.recipientId,
          data.contact,
          data.id,
          data.fileId,
          data.file,
          data.version,
          material,
          source.context,
        ])
      : "";
  if (data.action !== "continue") {
    const other = data.kind === "job" ? "chat" : "job";
    const peer = await fingerprint([who, data.id, other]);
    const oldPeer = await fingerprint([
      await fingerprint(data.account),
      data.id,
      other,
    ]);
    const records = await local.get([key, legacyKey, peer, oldPeer]);
    const related = records[peer] || records[oldPeer];
    // A file observation also rules out a new greeting. An uncertain greeting
    // must be resolved before any attachment action may be considered.
    const previous =
      records[key] ||
      records[legacyKey] ||
      (data.kind === "job" || related?.result === "unknown"
        ? related
        : undefined);
    const separate =
      data.action === "confirm" &&
      previous?.result === "reviewDialog" &&
      previous.binding === binding &&
      previous.time + ttl > Date.now();
    if (previous && !separate) {
      Object.assign(view, {
        action: data.kind === "job" ? "pin" : null,
        result: previous.result,
        time: previous.time,
      });
      return current;
    }
    current.previous = previous;
  }
  if (history) return fail("会话已有附件或请求，请人工核实，不重复操作。");
  if (readOnly && view.action !== "pair") {
    view.entry = data.kind === "job" ? data.action : null;
    view.action = data.kind === "job" ? "pin" : null;
  }
  return { ...current, key, binding };
}

async function processMessage(message) {
  if (message.type === "clear") {
    await session.clear();
    return { result: "cleared" };
  }
  const stored = await session.get(null);
  if (stored.source?.payload && stored.source.expires <= Date.now()) {
    const queue = readQueue(stored.queue);
    await session.clear();
    if (queue.length) {
      const { tab, doc, context, origin } = stored.source;
      // Keep only the page binding required to return a still-fresh observation.
      await session.set({
        queue,
        who: stored.who,
        source: { tab, doc, context, origin, expires: 0 },
      });
    }
    if (message.type !== "preview") return fail(changed);
    return { error: "筛选条件已过期。请在原简序页面重新打开扩展核对。" };
  }
  if (stored.pin?.expires <= Date.now()) {
    await session.remove(["pin", "pair"]);
    delete stored.pin;
    delete stored.pair;
  }
  if (stored.queue?.length) {
    stored.queue = readQueue(stored.queue);
    if (stored.queue.length) await session.set({ queue: stored.queue });
    else await session.remove("queue");
  }
  const prior = stored.review;
  await session.remove("review");
  const current = await inspect(stored);
  if (current.error) return current;
  const { view, data, pin, ref, key, binding, previous, source, who } = current;
  const digest = await fingerprint(current);
  if (message.type === "preview") {
    if (!view.action && !view.collect) return { view };
    const token = crypto.randomUUID();
    await session.set({
      review: { digest, token, expires: Date.now() + 90000 },
    });
    return { view, token };
  }
  if (
    !prior ||
    prior.token !== message.token ||
    prior.expires <= Date.now() ||
    prior.digest !== digest
  )
    return fail(changed);
  if (message.type === "transfer" && current.transfer?.length) {
    if (!(await localPage(source, { entries: current.transfer })))
      return fail("未能交给原简序页面，请先核对页面或待确认摘要。");
    await session.remove("queue");
    return { result: "transferred" };
  }
  if (message.type === "collect" && current.summaries?.length) {
    const event =
      data.kind === "list"
        ? "listing"
        : data.action === "continue"
          ? "existing"
          : "detail";
    const queue = enqueue(readQueue(stored.queue), current.summaries, event);
    if (queue.length > 20)
      return fail("暂存已满，请先回到原简序页面带回摘要。");
    await session.set({ queue, who });
    return { result: "collected" };
  }
  if (!view.action || !["pin", "act"].includes(message.type))
    return fail("无效操作");
  if (current.rules && message.type === "act") {
    if (view.discard)
      return fail(
        "还有其他页面的暂存摘要，请先在原页带回，或明确清除本次选择。",
      );
    await session.remove(["pin", "pair", "material"]);
    if (!current.transfer.length) await session.remove(["who", "queue"]);
    await session.set({
      rules: current.rules,
      source: { ...source, expires: Date.now() + ttl },
      ...(current.material ? { material: current.material } : {}),
    });
    return { result: "imported" };
  }
  if (!data || (message.type === "pin" && data.kind !== "job"))
    return fail("无效操作");
  if (data.kind === "job") {
    await session.set({ who, pin: { ...pin, expires: Date.now() + ttl } });
    if (message.type === "pin" || view.action === "pin")
      return { result: "pinned" };
  }
  const queue = readQueue(stored.queue);
  if (pin.summary && queue.length >= 20)
    return fail("请先带回暂存摘要，再进行下一步。");
  if (view.action === "pair" && current.pair) {
    await session.set({
      pair: current.pair,
      ...(pin.summary
        ? { queue: enqueue(queue, [pin.summary], "paired", stored.material) }
        : {}),
    });
    return { result: "paired" };
  }
  if (readOnly || !key || view.action !== data.action || message.type !== "act")
    return fail("该操作未获确认。");
  const reserved = data.action !== "continue";
  const time = Date.now();
  const observe = async (event) => {
    if (pin.summary)
      await session.set({
        queue: enqueue(
          queue,
          [pin.summary],
          event,
          view.paired ? stored.material : null,
          time,
        ),
      });
  };
  if (reserved) {
    await local.set({ [key]: { time, result: "unknown" } });
    await observe("unknown");
  }
  let reply;
  try {
    reply = await execute(ref.tab, ref.doc, data);
  } catch {
    return { result: reserved ? "unknown" : "checkChat" };
  }
  if (reply.error) {
    if (reserved) {
      if (previous) await local.set({ [key]: previous });
      else await local.remove(key);
      await session.set({ queue });
    }
    return fail(reply.error);
  }
  if (reserved) {
    await local.set({
      [key]: {
        time,
        result: reply.result,
        ...(reply.result === "reviewDialog" ? { binding } : {}),
      },
    });
    await observe(
      reply.result === "requested" && data.action === "automatic"
        ? "automatic"
        : reply.result,
    );
  }
  return { result: reserved ? reply.result : "checkChat" };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    sender.id !== chrome.runtime.id ||
    sender.url !== chrome.runtime.getURL("popup.html") ||
    !["preview", "clear", "pin", "act", "collect", "transfer"].includes(
      message?.type,
    )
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
