"use client";
import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { controlBoss, verifyBoss } from "@/api/career";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { Disclosure } from "@/components/shared/disclosure";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Text } from "@/components/ui/typeset";
import { SectionHeading } from "@/components/layout/headings";
import { PendingButton } from "@/components/shared/pending-button";
import { BossActions } from "./boss-actions";
import { BossControls, BossConnect, BossSearch, type SearchProps } from "./boss-access";
import {
  useBoss,
  capabilityNames,
  describeTime,
  cost,
  controlOf,
  type BossClient,
} from "./use-boss";
import type { ApplicationList } from "./application-list";
import type { Materials } from "./use-materials";

const statuses = {
  queued: "等待执行",
  checking: "正在复核",
  started: "调用已开始，待核实",
  unknown: "结果未知，勿重发",
  confirmed: "收到渠道回执",
  skipped: "未执行",
  conflict: "回执冲突，待核实",
};
const receipts = {
  opened: "已开聊",
  requested: "附件请求已受理",
  accepted: "对方同意接收",
  sent: "指定附件已发",
  read: "已读",
  replied: "已回复",
  declined: "对方拒绝",
  failed: "渠道报告失败",
};

function Attempts({
  client,
  items,
  session,
}: {
  client: BossClient;
  items: API.BossAttempt[];
  session: API.BossSession;
}) {
  const [limit, setLimit] = useState(10);
  const [canceling, setCanceling] = useState<API.BossAttempt>();
  const verified = items.filter((a) => a.state === "confirmed");
  const count = (event: API.BossReceipt["kind"]) =>
    verified.filter((a) => a.events.some((e) => e.kind === event)).length;
  return (
    <div className="grid min-w-0 gap-2">
      <SectionHeading>{session.simulated ? "模拟渠道记录" : "渠道记录"}</SectionHeading>
      <Text muted size="sm">
        已开聊 {count("opened")} · 附件请求已受理 {count("requested")} · 指定附件已发{" "}
        {count("sent")}。本人补记另列。
      </Text>
      {items.slice(0, limit).map((item) => {
        const r = item.review,
          p = r.posting;
        return (
          <div key={item.id} className="grid min-w-0 gap-1 border-b py-2">
            <Text medium size="sm" preserve>
              {[p.company, p.team, p.role, p.recipient].filter(Boolean).join(" · ")}
            </Text>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Badge variant="secondary">{capabilityNames[r.selection.action]}</Badge>
              <Text size="sm">
                {session.paused && item.state === "queued" ? "已暂停" : statuses[item.state]}
              </Text>
              {item.events.map((e, i) => (
                <Badge key={i} variant="outline">
                  {receipts[e.kind]} · {describeTime(e.occurred_at)}
                </Badge>
              ))}
            </div>
            {item.reason && (
              <Text size="sm" muted preserve>
                {item.reason}
              </Text>
            )}
            <Disclosure title={item.background ? "查看批次项" : "查看单岗操作"}>
              <Text preserve>
                {[
                  "操作编号 " + item.id,
                  item.background ? "批次 " + item.batch_id : "",
                  item.background
                    ? `本批已开始 ${item.used_count}/${item.max_count} 项，已预留 ${cost(item.reserved_fen)}，总上限 ${cost(item.max_fen)}。预留不代表已收费。`
                    : "",
                  describeTime(item.starts_at) + " 至 " + describeTime(item.ends_at),
                  item.started_at ? "开始于 " + describeTime(item.started_at) : "",
                  r.selection.message || (r.greeting === "platform" ? "平台默认问候" : ""),
                  r.attachment_id
                    ? r.attachment_name +
                      " · " +
                      r.attachment_version +
                      " · 简序 v" +
                      r.selection.expected_version
                    : "",
                  "费用上限 " + cost(r.fee_fen),
                ]
                  .filter(Boolean)
                  .join("\n")}
              </Text>
              {item.background &&
                !session.revoked &&
                ["queued", "checking"].includes(item.state) && (
                  <Button
                    variant="outline"
                    className="justify-self-start"
                    disabled={client.stopping}
                    onClick={() => setCanceling(item)}
                  >
                    取消此批次项
                  </Button>
                )}
              {client.data?.mode !== "off" &&
                !session.expired &&
                session.capabilities.includes("verify") &&
                !session.revoked &&
                item.started_at && (
                  <PendingButton
                    className="justify-self-start"
                    variant="outline"
                    busy={client.busy}
                    onClick={() => void client.update(() => verifyBoss({ attempt_id: item.id }))}
                  >
                    仅核查原操作
                  </PendingButton>
                )}
            </Disclosure>
          </div>
        );
      })}
      {limit < items.length && (
        <Button variant="outline" onClick={() => setLimit(limit + 20)}>
          查看更多渠道记录
        </Button>
      )}
      {canceling && (
        <ConfirmDialog
          title="取消这一项？"
          description={`仅取消 ${canceling.review.posting.company} · ${canceling.review.posting.team} · ${canceling.review.posting.role} · ${canceling.review.posting.recipient} 的${capabilityNames[canceling.review.selection.action]}。其他批次项不受影响，已开始的操作无法取消。`}
          confirmLabel="确认取消此项"
          destructive
          busy={client.stopping}
          onDismiss={() => setCanceling(undefined)}
          onConfirm={async () => {
            await client.update(
              () =>
                controlBoss({
                  ...controlOf(session),
                  operation: "cancel",
                  attempt_id: canceling.id,
                  consent: true,
                }),
              true
            );
            setCanceling(undefined);
          }}
        />
      )}
    </div>
  );
}

export function BossLink() {
  return (
    <Button variant="link" size="sm" asChild>
      <a href="https://www.zhipin.com/" target="_blank" rel="noopener noreferrer">
        前往 BOSS 直聘
        <ExternalLink />
      </a>
    </Button>
  );
}

export function BossPanel({
  owner,
  stage,
  list,
  m,
  filters,
  onFilters,
  onChoose,
  dirty,
}: Omit<SearchProps, "client" | "session"> & {
  owner: string;
  stage: number;
  list: ApplicationList;
  m: Materials;
}) {
  const client = useBoss(owner);
  const { data, error } = client;
  const [expanded, setExpanded] = useState(false);
  const session = data?.session;
  if (!data && !error) return null;
  if (data?.mode === "off" && !session && !error)
    return stage === 2 ? (
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Text muted size="sm">
          {data.reason}
        </Text>
        <BossLink />
      </div>
    ) : null;
  const pending =
    data?.attempts.filter((a) => ["checking", "queued", "started"].includes(a.state)).length ?? 0;
  const label =
    (session?.simulated ?? data?.mode === "sandbox") ? "BOSS 直聘 · 模拟环境" : "BOSS 直聘";
  const active =
    session && !session.expired && !session.paused && !session.revoked && data?.mode !== "off";
  const sameFilters =
    session?.filters &&
    Object.keys(filters).every(
      (key) =>
        filters[key as keyof API.BossFilters] === session.filters?.[key as keyof API.BossFilters]
    );
  return (
    <section className="grid min-w-0 gap-3" aria-label="BOSS 渠道">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <Button variant="outline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {label} · {session ? "授权与执行" : "连接渠道"}
          <ChevronDown />
        </Button>
        {session && (
          <Text size="sm" muted preserve>
            {session.label} ·{" "}
            {session.revoked
              ? "授权已撤销"
              : session.expired
                ? "授权已到期"
                : session.paused
                  ? "已暂停"
                  : `授权至 ${describeTime(session.expires_at)}`}{" "}
            · 在途 {pending}
          </Text>
        )}
        {session && (
          <BossControls
            key={session.grant_id + session.revision}
            client={client}
            session={session}
          />
        )}
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-2">
          <Text role="alert" size="sm" preserve>
            {error}
          </Text>
          <Button variant="outline" onClick={() => void client.refresh()}>
            刷新渠道状态
          </Button>
        </div>
      )}
      {data && expanded && (
        <div className="grid min-w-0 gap-4 border-y py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text size="sm" medium>
              {data.mode === "sandbox"
                ? "模拟环境，不触达真实招聘方"
                : data.reason || "请按岗位分别核实授权、费用与接收条件"}
            </Text>
            <Button variant="outline" disabled={client.busy} onClick={() => void client.refresh()}>
              更新记录
            </Button>
          </div>
          {!session && data.mode !== "off" && (
            <BossConnect client={client} days={data.retention_days} />
          )}
          {session && (
            <>
              <Text size="sm" muted preserve>
                {session.capabilities.map((c) => capabilityNames[c]).join(" · ")}。资料保留至{" "}
                {describeTime(session.retention_end)}。
              </Text>
              {session.daily_time && (
                <Text size="sm">
                  每日 {session.daily_time}（{session.zone}） · 上次计划{" "}
                  {describeTime(session.last_run)} · 下次 {describeTime(session.next_run)} · 截止{" "}
                  {describeTime(session.schedule_end)}
                </Text>
              )}
              {active && (stage === 0 || stage === 1) && (
                <BossSearch
                  key={session.grant_id + session.revision}
                  client={client}
                  session={session}
                  filters={filters}
                  onFilters={onFilters}
                  dirty={dirty}
                  onChoose={(job, identity) => {
                    onChoose(job, identity);
                    setExpanded(false);
                  }}
                />
              )}
              {active &&
                stage === 2 &&
                (session.last_error || !sameFilters ? (
                  <Text size="sm">请在方向页完成当前条件同步，或继续手动准备。</Text>
                ) : (
                  <BossActions
                    key={session.grant_id + session.revision}
                    client={client}
                    session={session}
                    list={list}
                    m={m}
                  />
                ))}
              {data.attempts.length > 0 && (
                <Attempts client={client} items={data.attempts} session={session} />
              )}
              {!data.attempts.length && stage === 3 && (
                <Text muted size="sm">
                  尚无渠道回执。手动投递可在下方补记。
                </Text>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
