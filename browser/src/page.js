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
    const element = one(document, "[data-cvory-screening]");
    return element
      ? { filters: element.dataset.cvoryScreening }
      : fail("请在简序应用筛选条件，并展开「浏览器单岗投递」。");
  }
  const job = /^\/job_detail\/([a-zA-Z0-9_~-]+)\.html$/.exec(location.pathname);
  const chat = /^\/web\/geek\/chat\/?$/.test(location.pathname);
  if (location.origin !== "https://www.zhipin.com" || (!job && !chat)) {
    return fail("请先在 BOSS 直聘登录，再打开单个职位详情或目标会话。");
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
      '[role="dialog"],.dialog-wrap,.dialog-container,.toast,.security-check',
    ).some((el) => risky.test(text(el)));
  if (guarded()) return fail("请本人处理登录、验证或费用提示。本次没有操作。");

  function identity() {
    const nav =
      one(document, ".user-nav .nav-figure") ||
      one(document, ".nav-figure") ||
      one(document, ".user-nav .user-name");
    const label =
      field(nav, ".label-text") ||
      field(nav, ".user-name") ||
      nav?.getAttribute("title") ||
      text(nav).split(" ")[0];
    if (!label || /登录|注册/.test(label)) return "";
    return label.slice(0, 80);
  }
  const account = identity();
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
        id: job[1],
        role,
        company,
        person,
        city: field(banner, ".text-city") || field(document, ".text-city"),
        salary: field(banner, ".salary"),
        jd,
        team: "",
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
      link?.pathname.match(/^\/job_detail\/([a-zA-Z0-9_~-]+)\.html$/)?.[1] ||
      "";
    const peer = field(active, ".name-text,.geek-name");
    if (!person || !company || (!role && !id) || (peer && peer !== person))
      return null;
    return {
      account: identity(),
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
  function version(root) {
    const marker = one(root, "[data-resume-id],[data-file-id],[data-version]");
    return JSON.stringify([
      marker?.dataset.resumeId,
      marker?.dataset.fileId,
      marker?.dataset.version,
      field(root, ".resume-version,.file-version,.update-time"),
    ]);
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
      /^(?:确定|确认|发送|发简历|发送简历|确认发送|同意)$/,
    );
    if (
      files.length !== 1 ||
      disabled(button) ||
      /删除|撤回|替换|交换微信|交换电话/.test(text(dialog))
    )
      return null;
    const recipient = field(dialog, ".boss-name,.name-text");
    if (recipient && recipient !== conversation()?.person) return null;
    return { button, file: files[0], version: version(dialog) };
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
          version: version(card),
          request: card.closest(".item-friend,.message-friend").id,
        },
      };
    }
    const button = exact(toolbar, ".toolbar-btn,button", /^发简历$/);
    if (files.length !== 1 || disabled(button) || risky.test(text(toolbar)))
      return null;
    return {
      button,
      data: {
        kind: "chat",
        ...target,
        action: "request",
        file: files[0],
        version: version(toolbar),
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
        fileNames(el, false).includes(state.data.file),
    );
  if (!command) return { data: state.data, history };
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
  let confirmed = state.data.action === "confirm";
  state.button.click();
  for (let n = 0; n < 32; n++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (guarded() || account !== identity()) break;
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
        same({ ...next, action: "open" }, state.data)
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
      if (requested.test(body) && !/失败|未发送/.test(body))
        return { result: "requested" };
      if (
        !/失败|发送中|未发送|请求/.test(body) &&
        (delivered.test(body) ||
          one(el, ".file-card,.resume-card,.attachment-card")) &&
        fileNames(el).length === 1 &&
        fileNames(el)[0] === state.data.file
      )
        return { result: "file" };
    }
    if (!confirmed && dialogs().length) {
      const ds = dialogs();
      const dialog = ds.length === 1 && confirmation(ds[0]);
      if (
        !dialog ||
        dialog.file !== state.data.file ||
        (JSON.parse(state.data.version).some(Boolean) &&
          state.data.version !== dialog.version) ||
        document.visibilityState !== "visible"
      )
        break;
      confirmed = true;
      dialog.button.click();
    }
  }
  return { result: "unknown" };
}
