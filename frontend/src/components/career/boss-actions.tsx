"use client";

import { useState } from "react";
import { reviewBoss, submitBoss } from "@/api/career";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { LabeledInput } from "@/components/shared/form-controls";
import { PendingButton } from "@/components/shared/pending-button";
import { SectionHeading } from "@/components/layout/headings";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/typeset";
import type { BrowserJobs } from "./browser-jobs";

import { protectedPacket, type ApplicationList, type PacketItem } from "./application-list";
import { currentFile, type Materials } from "./use-materials";
import {
  type Action,
  type BossClient,
  controlOf,
  capabilityNames,
  cost,
  describeTime,
  localMinute,
} from "./use-boss";

interface Approved {
  item: string;
  review: API.BossReview;
}
const names: Record<Action, string> = { open: "开聊", request: "请求附件", send: "递交附件" };
function describe(review: API.BossReview) {
  const { posting, selection } = review;
  const content =
    selection.action === "open"
      ? [
          "开聊后对方可能看到你的平台在线简历。",
          review.greeting === "custom"
            ? selection.message
            : review.greeting === "platform"
              ? "仅使用平台默认问候，不追加消息。"
              : "不开启额外问候。",
        ]
      : [
          `平台附件 ${review.attachment_name} · ${review.attachment_version} · 对应简序 v${selection.expected_version}`,
          review.automatic_delivery
            ? "对方同意后将自动递交这份附件。"
            : selection.action === "request"
              ? "本次仅请求对方接收。"
              : "递交给已核实的接收方。",
        ];
  return [
    posting.company,
    posting.team,
    posting.role,
    posting.recipient,
    capabilityNames[selection.action],
    ...content,
    cost(review.fee_fen),
    "有效至 " + describeTime(review.expires_at),
  ]
    .filter(Boolean)
    .join(" · ");
}
function compatible(item: PacketItem, c?: API.BossCandidate) {
  const p = item.packet;
  return (
    !!c &&
    c.current &&
    c.group === "priority" &&
    c.posting.active &&
    c.version === item.listingVersion &&
    p.channel === "BOSS 直聘" &&
    p.recipient === c.posting.recipient &&
    p.company === c.posting.company &&
    p.team === c.posting.team &&
    p.role === c.posting.role &&
    p.jd === c.posting.jd
  );
}

export function BossActions({
  client,
  session,
  list,
  m,
  browser,
}: {
  client: BossClient;
  session: API.BossSession;
  list: ApplicationList;
  m: Materials;
  browser: BrowserJobs;
}) {
  const [reviewing, setReviewing] = useState<Approved>();
  const [approvals, setApprovals] = useState<Approved[]>([]);
  const [pending, setPending] = useState<{ body: API.BossSubmit; items: Approved[] }>();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [notice, setNotice] = useState("");
  const rows = list.items.filter((i) => i.listingId);
  const eligible = (item: PacketItem) =>
    !protectedPacket(item, m) &&
    !list.editing[item.id] &&
    compatible(
      item,
      client.data?.candidates.find((c) => c.id === item.listingId)
    );
  function held(row: PacketItem, action: Action) {
    const ref = row.packet.boss_target?.ref;
    return !!ref && browser.blocked(ref, action);
  }
  function valid({ item, review }: Approved) {
    return (
      rows.some((row) => row.id === item && eligible(row) && !held(row, review.selection.action)) &&
      session.grant_id === review.selection.grant_id &&
      session.revision === review.selection.revision
    );
  }
  const approved = approvals.filter(valid);
  const batch = client.data?.background_available && session.capabilities.includes("batch");
  const demo = client.data?.mode === "sandbox" ? "模拟" : "";
  if (!rows.length)
    return (
      <Text size="sm" muted>
        从同步结果选择岗位，核对材料并加入清单后，可在此预览获准的操作。自备表格仅供手动交接。
      </Text>
    );
  if (
    !session.capabilities.includes("verify") ||
    !session.capabilities.some((cap) => cap === "open" || cap === "request" || cap === "send")
  ) {
    return (
      <Text muted size="sm">
        未同时获得外发和核查权限，可复制消息或下载材料后手动办理。
      </Text>
    );
  }
  async function preview(row: PacketItem, action: Action, standard = false) {
    const c = client.data?.candidates.find((c) => c.id === row.listingId);
    if (!c || !eligible(row) || held(row, action)) return;
    const selection: API.BossSelection = {
      ...controlOf(session),
      posting_id: c.id,
      posting_version: c.version,
      action,
      message: action === "open" && !standard ? row.packet.message : "",
      resume_id: action === "open" ? "" : row.packet.resume_id,
      expected_version: action === "open" ? 0 : row.packet.expected_version,
    };
    setNotice("");
    if (!currentFile(client.owner, selection)) {
      setNotice("简历有未同步修改或已换版，请重新准备。");
      return;
    }
    await client.run(
      () => reviewBoss(selection),
      (review) => setReviewing({ item: row.id, review })
    );
  }
  function prepareConfirmation(items: Approved[], background: boolean, now: number) {
    const limit = Math.min(...items.map((a) => Date.parse(a.review.expires_at)));
    const until = background ? Date.parse(end) : Math.min(limit, now + 120000);
    setNotice("");
    if (
      !items.length ||
      items.length > 50 ||
      items.some((a) => !valid(a)) ||
      until > limit ||
      until <= now ||
      (background &&
        (!start || !end || Date.parse(start) >= until || Date.parse(start) < now - 60000))
    ) {
      setNotice("请核对清单（1 至 50 项）、预览有效期和未来的执行时段。");
      return;
    }
    setPending({
      items,
      body: {
        request_id: crypto.randomUUID(),
        background,
        consent: true,
        items: items.map(({ review }) => ({
          selection: review.selection,
          digest: review.digest,
          consent: true,
        })),
        ...(background ? { starts_at: new Date(start).toISOString() } : {}),
        ends_at: new Date(until).toISOString(),
        max_count: items.length,
        max_fen: items.reduce((sum, a) => sum + a.review.fee_fen, 0),
      },
    });
  }
  async function execute() {
    if (!pending) return;
    const { items, body } = pending;

    if (items.some((a) => !valid(a) || !currentFile(client.owner, a.review.selection))) {
      setNotice("岗位或材料已变化，请重新预览。");
      setPending(undefined);
      return;
    }
    const ok = await client.update(() => submitBoss(body, { timeout: 120000 }));
    setPending(undefined);
    setReviewing(undefined);
    setApprovals((old) => old.filter((a) => !items.includes(a)));
    setNotice(
      ok
        ? "请在渠道记录中核实每个结果。"
        : "本次确认已结束，请刷新渠道记录。结果未知时请勿重复提交。"
    );
  }
  return (
    <div className="grid min-w-0 gap-3">
      <SectionHeading>{demo}渠道操作</SectionHeading>
      <Text muted size="sm">
        预览会核对渠道收件人和费用。附件仅核对对应的可见内容摘要，不上传文件。每个岗位一次只确认一个动作。
      </Text>
      {rows.map((row) => {
        const p = row.packet;
        const checked = approved.find((a) => a.item === row.id);
        return (
          <div key={row.id} className="grid min-w-0 gap-2 border-b pb-3">
            <Text medium preserve>
              {[p.company, p.team, p.role, p.recipient].filter(Boolean).join(" · ")}
            </Text>
            {!eligible(row) ? (
              <Text size="sm">
                材料、岗位或收件方待核实。请完成编辑，或重新从同步岗位准备材料。
              </Text>
            ) : checked ? (
              <>
                <Text size="sm" preserve>
                  {describe(checked.review)}
                </Text>
                <Button
                  className="justify-self-start"
                  variant="outline"
                  onClick={() => setApprovals(approved.filter((a) => a.item !== row.id))}
                >
                  取消此项确认
                </Button>
              </>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {(["open", "request", "send"] as const)
                    .filter((action) => session.capabilities.includes(action))
                    .map((action) => (
                      <PendingButton
                        key={action}
                        busy={client.busy}
                        disabled={held(row, action) || (action !== "open" && !row.attachment)}
                        variant="outline"
                        onClick={() => void preview(row, action)}
                      >
                        预览{names[action]}
                      </PendingButton>
                    ))}
                  {session.capabilities.includes("open") && (
                    <Button
                      variant="ghost"
                      disabled={client.busy || held(row, "open")}
                      onClick={() => void preview(row, "open", true)}
                    >
                      仅平台问候
                    </Button>
                  )}
                </div>
                {(held(row, "open") || held(row, "send")) && (
                  <Text muted size="sm">
                    {browser.recordsUnavailable
                      ? "跟进记录尚未核对完成，请在跟进中确认记录已加载并保存。"
                      : "同一岗位已有操作或待核实记录，已暂停相关动作。请在跟进中核对原记录。"}
                  </Text>
                )}
                {!row.attachment && (
                  <Text muted size="sm">
                    如需递交附件，请先核对并选用账号稿件。
                  </Text>
                )}
              </>
            )}
          </div>
        );
      })}
      {reviewing && !pending && valid(reviewing) && (
        <div className="grid min-w-0 gap-3">
          <Text medium>
            {demo}核对 · {capabilityNames[reviewing.review.selection.action]}
          </Text>
          <Text preserve>{describe(reviewing.review)}</Text>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={client.busy}
              onClick={() => prepareConfirmation([reviewing], false, Date.now())}
            >
              仅办理这一项
            </Button>
            {batch && (
              <Button
                disabled={client.busy}
                variant="outline"
                onClick={() => {
                  setApprovals([
                    ...approved.filter(
                      (a) => a.review.selection.posting_id !== reviewing.review.selection.posting_id
                    ),
                    reviewing,
                  ]);
                  setReviewing(undefined);
                }}
              >
                确认本项并加入批次
              </Button>
            )}
            <Button variant="ghost" onClick={() => setReviewing(undefined)}>
              取消预览
            </Button>
          </div>
        </div>
      )}
      {batch && approved.length > 0 && (
        <div className="grid min-w-0 gap-3">
          <Text medium>
            已确认 {approved.length} 项 · 上限{" "}
            {cost(approved.reduce((sum, a) => sum + a.review.fee_fen, 0))}
          </Text>
          <Text muted size="sm">
            仅在以下时段执行已确认的目标，新增岗位不会补位。材料或岗位变化需重审。
          </Text>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <LabeledInput
              type="datetime-local"
              label="开始时间（本地）"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
            <LabeledInput
              type="datetime-local"
              label="截止时间（本地）"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setStart(localMinute(new Date(Date.now() + 120000)));
                setEnd(localMinute(new Date(Date.now() + 1800000)));
              }}
            >
              两分钟后至半小时内
            </Button>
            <Button
              disabled={client.busy || !start || !end}
              onClick={() => prepareConfirmation(approved, true, Date.now())}
            >
              核对自动执行清单
            </Button>
          </div>
        </div>
      )}
      {notice && (
        <Text size="sm" preserve role="status">
          {notice}
        </Text>
      )}
      {pending && (
        <ConfirmDialog
          title={
            demo +
            (pending.body.background
              ? "按清单自动执行？"
              : capabilityNames[pending.items[0].review.selection.action] + "？")
          }
          description={
            <Text as="span" preserve>
              {[
                session.label +
                  " · " +
                  (pending.body.starts_at ? describeTime(pending.body.starts_at) : "立即") +
                  " 至 " +
                  describeTime(pending.body.ends_at),
                "最多 " +
                  pending.body.max_count +
                  " 项 · 总费用不超过 " +
                  cost(pending.body.max_fen),
                ...pending.items.map((item) => describe(item.review)),
                "仅执行上述操作。发出后无法保证撤回。",
              ].join("\n\n")}
            </Text>
          }
          confirmLabel={demo + (pending.body.background ? "确认自动执行" : "确认办理")}
          onDismiss={() => setPending(undefined)}
          onConfirm={() => void execute()}
          busy={client.busy}
        />
      )}
    </div>
  );
}
