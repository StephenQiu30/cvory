import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const hooks = registerHooks({
  resolve(s, c, next) {
    return next(["./job-rules", "./job-import"].includes(s) ? s + ".ts" : s, c);
  },
});
const { readObservations, mergeObservations, observedRows, blockedEffect } =
  await import("./browser-jobs.ts");
const { groupRows } = await import("./job-import.ts");
hooks.deregister();

const now = Date.parse("2026-12-31T15:30:00Z");
const job = {
  ref: "a-1",
  company: "虚构云帆",
  role: "后端开发",
  team: "",
  city: "杭州",
  salary: "30-40K",
  jd: "Java",
  event: "detail",
  at: now,
};
const read = (rows) => readObservations(JSON.stringify(rows), now);
test("网页摘要拒绝夹带字段、链接凭据、越界、过期和伪造渠道事件", () => {
  assert.deepEqual(read([job]), [job]);
  for (const extra of [
    { event: "sent" },
    { event: "confirmed" },
    { event: "__proto__" },
    { ref: "../a" },
    { chat: "消息正文" },
    { account: "a" },
    { recipient_id: "b" },
    { city: "https://example.com" },
    { jd: "cookie=secret" },
    { jd: "联系 www.example.invalid" },
    { team: "password：虚构示例" },
    { jd: "Java · Bearer fictional_value" },
    { jd: "仅查看 javascript:void(0)" },
    { role: "后端开发，验证码：000000" },
    { jd: "A".repeat(4001) },
    { at: now - 1800001 },
    { at: now + 2000 },
    { material: "fake" },
  ]) {
    assert.equal(read([job, { ...job, ...extra }]), undefined);
  }
  assert.equal(read([]), undefined);
  assert.equal(read(Array(21).fill(job)), undefined);
});
test("未保存的跟进更正只能增加限制，不能绕过已知冲突", () => {
  const holds = (saved, edit, action) =>
    blockedEffect(
      job.ref,
      action,
      [],
      [
        {
          packet: { boss_target: { ref: job.ref, source: "manual" } },
          manual_action: saved,
          pending: { value: { manual_action: edit } },
        },
      ],
      []
    );
  assert.equal(holds("none", "uncertain", "send"), true);
  assert.equal(holds("none", "submitted", "request"), true);
  assert.equal(holds("none", "contacted", "open"), true);
  assert.equal(holds("none", "contacted", "send"), false);
  assert.equal(holds("submitted", "none", "send"), true);
});
test("同名双岗可区分，重复观察去重，手工行不能冒用网页来源", () => {
  const rows = mergeObservations(
    [job],
    [job, { ...job, ref: "b-2" }, { ...job, at: now + 1, event: "requested" }]
  );
  assert.equal(rows.length, 3);
  const web = observedRows(rows);
  assert.equal(web.length, 2);
  const manual = { ...web[0], line: 1, browser: false };
  const distinct = groupRows([manual, ...web]);
  assert.equal(distinct.length, 3);
  const updates = observedRows([...rows, { ...job, at: now + 2, salary: "15K" }]);
  assert.equal(groupRows(updates).filter((j) => j.concerns.length > 0).length, 2);
});
test("冲突按岗位编号和动作拦截，已开聊不误算已递交，未知结果阻止重试", () => {
  const holds = (event, action, ref = "a-1") =>
    blockedEffect(ref, action, [{ ...job, event }], [], []);
  assert.equal(holds("detail", "open"), false);
  assert.equal(holds("opened", "open"), true);
  assert.equal(holds("opened", "send"), false);
  assert.equal(holds("requested", "send"), true);
  assert.equal(holds("unknown", "open"), true);
  assert.equal(holds("unknown", "send", "a-2"), false);
  const row = {
    packet: { boss_target: { ref: job.ref, source: "browser" } },
    manual_action: "contacted",
  };
  assert.equal(blockedEffect(job.ref, "open", [], [row], []), true);
  assert.equal(blockedEffect(job.ref, "send", [], [row], []), false);
  assert.equal(
    blockedEffect(job.ref, "request", [], [{ ...row, manual_action: "submitted" }], []),
    true
  );
  const attempt = {
    state: "unknown",
    review: { posting: { external_id: job.ref }, selection: { action: "request" } },
  };
  assert.equal(blockedEffect(job.ref, "send", [], [], [attempt]), true);
  assert.equal(blockedEffect(job.ref, "send", [], [], [{ ...attempt, state: "skipped" }]), false);
});

test("普通申请不等于已发，只有渠道能重新查证对方能否接收，自动递交和未知时不能重试", () => {
  const attempt = {
    state: "confirmed",
    review: { posting: { external_id: job.ref }, selection: { action: "request" } },
    events: [{ kind: "requested" }],
  };
  const held = (action, changes = {}, from = "channel") =>
    blockedEffect(job.ref, action, [], [], [{ ...attempt, ...changes }], from);
  assert.equal(held("send"), false);
  assert.equal(held("request"), true);
  assert.equal(held("open"), true);
  assert.equal(held("send", {}, "browser"), true);
  assert.equal(held("send", { review: { ...attempt.review, automatic_delivery: true } }), true);
  assert.equal(held("send", { events: [{ kind: "sent" }] }), true);
  assert.equal(held("send", { state: "conflict" }), true);
});

test("清单已有开聊或申请时优先使用后续事实，旧详情的立即沟通不会重新入选", async () => {
  const { compareListing, emptyFilters } = await import("./job-rules.ts");
  const detail = { ...job, contact_status: "立即沟通" };
  const status = (event) => {
    const web = observedRows(mergeObservations([detail], [{ ...detail, event, at: now + 1 }]));
    assert.equal(web.length, 1);
    return compareListing(web[0], { ...emptyFilters, skip_contacted: "yes" }).group;
  };
  assert.equal(status("opened"), "excluded");
  assert.equal(status("requested"), "excluded");
  assert.equal(status("unknown"), "check");
  assert.equal(status("detail"), "priority");
});
