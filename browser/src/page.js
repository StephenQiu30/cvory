// Chrome serializes this function into an isolated world in the active top frame.
// Never read storage, cookies, page JS or network responses from the job site.
export async function inspectPage(command) {
  const visible = (el) =>
    el?.getClientRects().length &&
    getComputedStyle(el).visibility === "visible";
  const all = (root, selector) =>
    [...(root?.querySelectorAll(selector) ?? [])].filter(visible);
  const one = (root, selector) => {
    const nodes = all(root, selector);
    return nodes.length === 1 ? nodes[0] : null;
  };
  const text = (el) => (el?.innerText || "").trim().replace(/\s+/gu, " ");
  const field = (el, selector) => text(one(el, selector));
  const fail = (error) => ({ error });
  const exact = (root, selector, re) => {
    const nodes = all(root, selector).filter((el) => re.test(text(el)));
    return nodes.length === 1 ? nodes[0] : null;
  };
  if (command === "filters") {
    if (
      !["http:", "https:"].includes(location.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(location.hostname) ||
      !/^\/career\/?$/.test(location.pathname)
    )
      return fail("请回到本机简序页面。");
    const element = one(document, "[data-cvory-screening]");
    return element
      ? { filters: element.dataset.cvoryScreening }
      : fail("请在简序应用筛选条件，并展开「浏览器单岗投递」。");
  }
  const job = /^\/job_detail\/([a-zA-Z0-9_~-]+)\.html$/.exec(location.pathname);
  const chat = /^\/web\/geek\/chat\/?$/.test(location.pathname);
  const list = /^\/web\/geek\/job\/?$/.test(location.pathname);
  if (
    location.origin !== "https://www.zhipin.com" ||
    (!job && !chat && !list)
  ) {
    return fail("请先在 BOSS 直聘登录，再打开职位列表、详情或目标会话。");
  }
  const risky =
    /(?:充值|付费|购买|扣费|消耗|直豆|牛人币|VIP特权|安全验证|验证码|操作频繁|今日.*上限|访问异常|[¥￥]\s*\d)/iu;
  const guarded = () =>
    all(
      document,
      '.login-dialog,.login-mask,.verify-wrap,.geetest_panel,iframe[src*="verify"]',
    ).length ||
    all(
      document,
      '[role="dialog"],.dialog-wrap,.dialog-container,.dialog-v2,.toast,.security-check',
    ).some((el) => risky.test(text(el)));
  if (guarded()) return fail("请本人处理登录、验证或费用提示。本次没有操作。");

  const identifier = (value) =>
    /^[A-Za-z0-9_~-]{1,120}$/.test(value || "") ? value : "";
  function uniqueId(root, names) {
    if (!root) return "";
    const ids = new Set();
    for (const key of names) {
      const attr = "data-" + key;
      for (const el of [root, ...all(root, "[" + attr + "]")]) {
        if (!el.hasAttribute(attr)) continue;
        const value = identifier(el.getAttribute(attr));
        if (!value) return "";
        ids.add(value);
      }
    }
    return ids.size === 1 ? [...ids][0] : "";
  }
  function navigation() {
    return (
      one(document, ".user-nav .nav-figure") ||
      one(document, ".nav-figure") ||
      one(document, ".user-nav .user-name")
    );
  }
  function identity() {
    const nav = navigation();
    const label =
      field(nav, ".label-text") ||
      field(nav, ".user-name") ||
      nav?.getAttribute("title") ||
      text(nav).split(" ")[0];
    if (!label || /登录|注册/.test(label)) return "";
    return label.slice(0, 80);
  }
  const account = identity();
  const accountId = uniqueId(navigation(), ["geek-id", "account-id"]);
  if (!account) return fail("无法核对当前求职账号，请先登录 BOSS 直聘并刷新。");
  const dialogs = () =>
    all(
      document,
      '[role="dialog"],.dialog-wrap,.dialog-container,.dialog-v2',
    ).filter(
      (el, i, list) =>
        !list.some((other) => el !== other && other.contains(el)),
    );
  const disabled = (button) =>
    !button ||
    button.matches(":disabled,.disabled,.unable,[aria-disabled=true]") ||
    !!button.closest("[inert], [aria-disabled=true]") ||
    getComputedStyle(button).pointerEvents === "none";
  const cleanName = (s) =>
    s.replace(/\s*(?:在线|刚刚活跃|今日活跃|\d+分钟前活跃)$/u, "").trim();
  function metadata(info, employer, recruiter) {
    const result = {
      experience: field(
        info,
        ".job-experience,.text-experiece,.text-experience",
      ),
      education: field(info, ".job-degree,.text-degree,.job-education"),
      industry: field(employer, ".company-industry"),
      size: field(employer, ".company-size"),
      funding: field(employer, ".company-stage,.company-funding"),
      activity: field(recruiter, ".boss-active,.active-time,.boss-active-time"),
    };
    return Object.fromEntries(
      Object.entries(result).filter(([, value]) => value),
    );
  }
  // Only currently visible cards. Never follow links, scroll or inspect application state.
  if (list) {
    if (command || dialogs().length) return fail("列表只能在关闭弹窗后核对。");
    const visibleCards = all(document, ".job-card-wrapper").filter((el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.top < innerHeight &&
        rect.bottom > 0 &&
        rect.right > 0 &&
        rect.left < innerWidth &&
        getComputedStyle(el).opacity !== "0"
      );
    });
    const rows = [];
    for (const card of visibleCards) {
      if (rows.length === 20) break;
      const links = all(card, 'a[href*="/job_detail/"]');
      const ids = new Set(
        links.map((a) =>
          a.origin === location.origin
            ? identifier(
                a.pathname.match(
                  /^\/job_detail\/([a-zA-Z0-9_~-]+)\.html$/,
                )?.[1],
              )
            : "",
        ),
      );
      const id = [...ids][0];
      const role = field(card, ".job-name");
      const company = field(card, ".company-name");
      if (
        !id ||
        ids.size !== 1 ||
        !role ||
        !company ||
        /职位已关闭|岗位已下线|停止招聘/.test(text(card))
      )
        continue;
      const row = {
        id,
        company,
        role,
        team: "",
        city: field(card, ".job-area,.text-city"),
        salary: field(card, ".salary"),
        jd: field(card, ".job-description,.job-summary"),
        ...metadata(card, card, card),
      };
      if (!rows.some((r) => JSON.stringify(r) === JSON.stringify(row)))
        rows.push(row);
    }
    if (!rows.length)
      return fail("当前视口没有能核对编号、职位与公司的岗位。请在详情页核对。");
    return { data: { kind: "list", account, accountId, rows } };
  }
  function detail() {
    const side = one(document, ".sider-company");
    const banner =
      one(document, ".job-banner") || one(document, ".job-primary");
    const boss = one(document, ".job-boss-info");
    const company =
      field(side, ".company-info a") ||
      field(side, 'a[href*="/gongsi/"]') ||
      (side?.innerText ?? "")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .find((s) => s !== "公司基本信息") ||
      field(banner, ".company-name");
    const person = cleanName(field(boss, ".name") || field(boss, "h2"));
    const role = field(banner, "h1") || field(document, "h1");
    // The company introduction also uses .job-sec-text on live detail pages.
    const jd =
      field(document, ".job-detail-section > .job-sec-text") ||
      field(document, ".job-sec-text:not(.company-info-box .job-sec-text)");
    const button = exact(
      banner || document,
      ".btn-startchat,.op-btn-chat,a,button",
      /^(立即沟通|继续沟通)$/u,
    );
    if (
      !company ||
      !person ||
      !role ||
      !jd ||
      !button ||
      disabled(button) ||
      dialogs().length ||
      /职位已关闭|岗位已下线|停止招聘/.test(text(banner)) ||
      risky.test(text(button.parentElement))
    )
      return null;
    return {
      button,
      data: {
        kind: "job",
        account,
        accountId,
        recipientId: uniqueId(boss, ["boss-id", "recipient-id"]),
        id: job[1],
        role,
        company,
        person,
        city: field(banner, ".text-city") || field(document, ".text-city"),
        salary: field(banner, ".salary"),
        jd,
        team: "",
        ...metadata(banner, side, boss),
        contact_status: text(button),
        action: text(button) === "立即沟通" ? "open" : "continue",
      },
    };
  }
  const panel = () =>
    one(document, "#current-panel") || one(document, ".chat-conversation");
  function conversation() {
    const root = panel();
    const head = one(root, ".top-info-content") || one(root, ".chat-header");
    const active =
      one(document, ".user-list-content .friend-content.selected") ||
      one(document, ".user-list-content li.active");
    const person = field(head, ".name-text");
    const company =
      field(head, ".name-content div > span:first-child") ||
      field(head, ".company-name");
    const role =
      field(head, ".job-name") ||
      field(root, ".chat-position .job-name") ||
      field(active, ".job-name,.position-name,.job-title");
    const link = one(
      root,
      '.top-info-content a[href*="/job_detail/"],.chat-position a[href*="/job_detail/"]',
    );
    const id =
      link?.origin === location.origin
        ? identifier(
            link.pathname.match(/^\/job_detail\/([a-zA-Z0-9_~-]+)\.html$/)?.[1],
          )
        : "";
    const peer = field(active, ".name-text,.geek-name");
    const recipientId = uniqueId(head, ["boss-id", "recipient-id"]);
    const selectedId = uniqueId(active, ["boss-id", "recipient-id"]);
    if (
      !person ||
      !company ||
      (!role && !id) ||
      (peer && peer !== person) ||
      (selectedId && selectedId !== recipientId)
    )
      return null;
    return {
      account: identity(),
      accountId: uniqueId(navigation(), ["geek-id", "account-id"]),
      recipientId,
      person,
      company,
      role,
      id,
      contact: active?.dataset.id || active?.id || "",
    };
  }
  const outgoing = () => all(panel(), ".item-myself, .message-self");
  const requested =
    /附件简历请求已发送|已发出简历请求|等待对方同意|已申请发送简历/;
  const delivered = /附件简历已发送给|简历已成功发送|已发送附件简历(?!请求)/;
  function fileNames(root, allowText = true) {
    const labels = all(
      root,
      ".resume-name,.file-name,.attachment-name,[data-resume-name],.resume-title",
    );
    if (labels.length > 1) return [];
    const values = labels.map((el) => text(el));
    if (!labels.length && allowText)
      values.push(...(root?.innerText || "").split("\n").map((s) => s.trim()));
    return values.filter(
      (name) =>
        name &&
        /\.(pdf|docx?)$/iu.test(name) &&
        name.length < 200 &&
        !/[…]|\.\.\./.test(name),
    );
  }
  function fileInfo(root) {
    const labels = all(
      root,
      ".resume-name,.file-name,.attachment-name,[data-resume-name],.resume-title",
    );
    const marker =
      labels.length === 1
        ? labels[0].closest("[data-file-id],[data-resume-id]")
        : null;
    if (
      !marker ||
      !root.contains(marker) ||
      all(root, "[data-file-id],[data-resume-id]").length > 1
    )
      return { fileId: "", version: "" };
    const fileId = uniqueId(marker, ["file-id", "resume-id"]);
    const version = uniqueId(marker, [
      "version",
      "file-version",
      "resume-version",
    ]);
    return { fileId, version };
  }
  function confirmation(dialog) {
    if (
      !dialog ||
      risky.test(text(dialog)) ||
      !/(?:发送|递交|发给|发一份).{0,32}简历|简历.{0,16}发送/.test(text(dialog))
    )
      return null;
    const files = fileNames(dialog);
    const button = exact(
      dialog,
      '.btn-sure-v2,button,[role="button"],.btn-sure',
      /^(?:发送附件简历|发送简历|确认发送|确认递交)$/,
    );
    if (
      files.length !== 1 ||
      disabled(button) ||
      /删除|撤回|替换|交换微信|交换电话|转发|群发|自动发送|同步发送|同时发送|申请|另发|委托|授权/.test(
        text(dialog),
      )
    )
      return null;
    const recipients = all(dialog, ".boss-name,.name-text");
    if (
      recipients.length > 1 ||
      (recipients.length && text(recipients[0]) !== conversation()?.person)
    )
      return null;
    const target = conversation();
    if (!target) return null;
    for (const [attrs, expected] of [
      [["boss-id", "recipient-id"], target.recipientId],
      [["job-id"], target.id],
      [["geek-id", "account-id"], target.accountId],
    ]) {
      const selector = attrs.map((attr) => "[data-" + attr + "]").join(",");
      if (
        (dialog.matches(selector) || all(dialog, selector).length) &&
        (!expected || uniqueId(dialog, attrs) !== expected)
      )
        return null;
    }
    return { button, file: files[0], ...fileInfo(dialog) };
  }
  function attachment() {
    const target = conversation();
    if (!target) return null;
    const ds = dialogs();
    if (ds.length > 1) return null;
    if (ds.length) {
      const dialog = confirmation(ds[0]);
      if (!dialog) return null;
      return {
        button: dialog.button,
        data: {
          kind: "chat",
          ...target,
          action: "confirm",
          file: dialog.file,
          fileId: dialog.fileId,
          version: dialog.version,
        },
      };
    }
    const toolbar =
      one(panel(), ".editor-container") || one(panel(), ".chat-editor");
    const files = fileNames(toolbar, false);
    const cards = all(
      panel(),
      ".item-friend .message-card-wrap,.message-friend .message-card-wrap",
    ).filter(
      (card) =>
        /我想要一份您的附件简历|向您索要附件简历/.test(text(card)) &&
        exact(card, "button,.btn-sure-v2,[role=button]", /^同意$/),
    );
    if (cards.length) {
      const card = cards[0];
      const agree = exact(card, "button,.btn-sure-v2,[role=button]", /^同意$/);
      const names = fileNames(card, false);
      if (
        cards.length !== 1 ||
        names.length !== 1 ||
        disabled(agree) ||
        risky.test(text(card))
      )
        return null;
      return {
        button: agree,
        data: {
          kind: "chat",
          ...target,
          action: "accept",
          file: names[0],
          ...fileInfo(card),
          request: card.closest(".item-friend,.message-friend").id,
        },
      };
    }
    const button = exact(
      toolbar,
      ".toolbar-btn,button",
      /^(发简历|申请发送简历|申请发送附件简历)$/,
    );
    if (files.length !== 1 || disabled(button) || risky.test(text(toolbar)))
      return null;
    // A generic send control does not establish whether a click is a request
    // or an immediate delivery. Never click it just to find out.
    const hint = field(toolbar, ".resume-tip,.resume-notice");
    const requestOnly =
      /^(仅申请接收，不会自动发送|仅发送申请，不会发送简历)[。！]?$/.test(hint);
    const auto =
      /^(对方同意后将自动发送附件简历|申请获同意后自动递交附件简历)[。！]?$/.test(
        hint,
      );
    return {
      button,
      data: {
        kind: "chat",
        ...target,
        action: requestOnly ? "request" : auto ? "automatic" : "unclear",
        file: files[0],
        ...fileInfo(toolbar),
      },
    };
  }
  const state = job ? detail() : attachment();
  if (!state)
    return fail(
      job
        ? "未能唯一识别在招岗位、公司、招聘方和沟通按钮。请核对详情页。"
        : "请核对当前会话的职位、公司和招聘方，并确认平台已选中唯一附件。未显示完整文件名时暂停。",
    );
  const history =
    !job &&
    outgoing().some(
      (el) =>
        requested.test(text(el)) ||
        delivered.test(text(el)) ||
        all(el, ".file-card,.resume-card,.attachment-card").length ||
        fileNames(el, false).length > 0,
    );
  if (!command) return { data: state.data, history };
  if (
    !state.data.accountId ||
    !state.data.recipientId ||
    !state.data.id ||
    (!job &&
      (!state.data.fileId ||
        !state.data.version ||
        state.data.action === "unclear" ||
        (state.data.action === "accept" && !state.data.request)))
  )
    return fail("无法唯一核对账号、目标或附件，请本人核实。");
  if (history) return fail("会话已有附件或请求，请人工核实，不重复操作。");
  // Re-read the entire reviewed snapshot and click in this same task.
  const same = (a, b) =>
    a &&
    b &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((key) => a[key] === b[key]);
  if (
    document.visibilityState !== "visible" ||
    !same(command, state.data) ||
    guarded()
  ) {
    return fail("页面或目标发生变化，请重新核对。");
  }
  const previous = new Set(outgoing());
  const oldIds = new Set([...previous].map((el) => el.id).filter(Boolean));
  const context = conversation();
  state.button.click();
  for (let n = 0; n < 32; n++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (
      guarded() ||
      account !== identity() ||
      accountId !== uniqueId(navigation(), ["geek-id", "account-id"])
    )
      break;
    if (job) {
      if (
        state.data.action === "open" &&
        dialogs().some((el) => /沟通已发起|沟通成功|已发送招呼/.test(text(el)))
      )
        return { result: "opened" };
      const next = detail()?.data;
      if (
        next?.action === "continue" &&
        state.data.action === "open" &&
        same(
          { ...next, action: "open", contact_status: "立即沟通" },
          state.data,
        )
      )
        return { result: "opened" };
      continue;
    }
    if (!same(context, conversation())) break;
    const fresh = outgoing().filter(
      (el) =>
        !previous.has(el) &&
        el.id &&
        !oldIds.has(el.id) &&
        [...previous].every(
          (old) =>
            old.isConnected &&
            old.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
    );
    for (const el of fresh) {
      const body = text(el);
      if (
        ["request", "automatic"].includes(state.data.action) &&
        requested.test(body) &&
        !/失败|未发送/.test(body)
      )
        return { result: "requested" };
      const evidence = fileInfo(el);
      if (
        state.data.action !== "request" &&
        evidence.fileId === state.data.fileId &&
        evidence.version === state.data.version &&
        !/失败|发送中|未发送|请求/.test(body) &&
        (delivered.test(body) ||
          one(el, ".file-card,.resume-card,.attachment-card")) &&
        fileNames(el).length === 1 &&
        fileNames(el)[0] === state.data.file
      )
        return { result: "file" };
    }
    if (dialogs().length) {
      const ds = dialogs();
      const dialog = ds.length === 1 && confirmation(ds[0]);
      if (
        state.data.action === "confirm" ||
        !dialog ||
        dialog.file !== state.data.file ||
        dialog.fileId !== state.data.fileId ||
        dialog.version !== state.data.version ||
        document.visibilityState !== "visible"
      )
        break;
      // One explicit approval authorizes at most one click. A new dialog
      // must be inspected again and authorized as a separate delivery.
      return { result: "reviewDialog" };
    }
  }
  return { result: "unknown" };
}
