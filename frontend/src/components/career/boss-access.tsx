"use client";
import { useState } from "react";
import { bossOffer, controlBoss, grantBoss, scheduleBoss, syncBoss } from "@/api/career";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/typeset";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { SectionHeading } from "@/components/layout/headings";
import { LabeledInput } from "@/components/shared/form-controls";
import { PendingButton } from "@/components/shared/pending-button";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { Disclosure } from "@/components/shared/disclosure";
import { nextOccurrence } from "@/lib/storage/job-schedule";
import { publicQuery, filtersEqual } from "@/lib/storage/job-rules";
import {
  type BossClient,
  type Capability,
  capabilityNames,
  controlOf,
  describeTime,
  localMinute,
} from "./use-boss";
import { TextField } from "./fields";
import type { Job } from "./preparation";

type Option = Exclude<API.BossControl["operation"], "cancel">;
const options = {
  pause: ["暂停执行", "停止新的同步和外发。已开始的项目仍需核查，已发内容无法保证撤回。"],
  resume: ["恢复执行", "仅重新核对尚未开始且仍在原时间窗内的批次项。已错过的筛选不会补跑。"],
  revoke: [
    "撤销渠道授权",
    "永久停止本次授权及旧日程。未开始的操作会取消，已在途的结果请到平台核对。平台侧授权请在对应服务中另行管理。",
  ],
  stop_schedule: [
    "停止每日筛选",
    "只停止定时找岗。已确认的独立批次仍会执行，需要同时停止时请选择暂停执行。",
  ],
  erase: [
    "清除渠道资料",
    "永久删除此处留存的岗位、日程、动作和核查记录，无法再查证。已发材料和平台记录不受影响。",
  ],
};

export function BossControls({
  client,
  session,
}: {
  client: BossClient;
  session: API.BossSession;
}) {
  const [pending, setPending] = useState<Option>();
  const urgent = pending === "pause" || pending === "revoke";
  const actions: Option[] = session.revoked
    ? ["erase"]
    : [
        ...(session.expired || (session.paused && client.data?.mode === "off")
          ? []
          : [session.paused ? ("resume" as const) : ("pause" as const)]),
        ...(session.daily_time ? ["stop_schedule" as const] : []),
        "revoke",
      ];
  return (
    <div className="flex min-w-0 flex-wrap gap-2">
      {actions.map((option) => (
        <Button
          key={option}
          variant={option === "pause" ? "default" : "outline"}
          disabled={client.stopping || (client.busy && option !== "pause" && option !== "revoke")}
          onClick={() => setPending(option)}
        >
          {options[option][0]}
        </Button>
      ))}
      {pending && (
        <ConfirmDialog
          title={options[pending][0] + "？"}
          description={options[pending][1]}
          confirmLabel={"确认" + options[pending][0]}
          destructive={pending === "revoke" || pending === "erase"}
          busy={urgent ? client.stopping : client.busy}
          onDismiss={() => setPending(undefined)}
          onConfirm={async () => {
            await client.update(
              () => controlBoss({ ...controlOf(session), operation: pending, consent: true }),
              urgent
            );
            setPending(undefined);
          }}
        />
      )}
    </div>
  );
}

export function BossConnect({ client, days }: { client: BossClient; days: number }) {
  const [offer, setOffer] = useState<API.BossOffer>();
  const [selected, setSelected] = useState<Capability[]>(["read"]);
  const [end, setEnd] = useState("");
  const missingVerification =
    selected.some((c) => c === "open" || c === "request" || c === "send" || c === "batch") &&
    !selected.includes("verify");
  return (
    <div className="grid min-w-0 justify-items-start gap-3">
      <Text muted size="sm">
        先核实已绑定的本人账号。简序仅向获准的渠道服务提供账号标识，不需要平台密码或浏览器登录信息。
      </Text>
      <PendingButton
        variant="outline"
        busy={client.busy}
        onClick={() =>
          void client.run(
            () => bossOffer(),
            (value) => {
              setOffer(value);
              setSelected(["read"]);
              setEnd(
                localMinute(
                  new Date(
                    Math.min(
                      Date.parse(value.expires_at),
                      Date.now() + Math.min(days, 7) * 86400000
                    )
                  )
                )
              );
            }
          )
        }
      >
        核实渠道权限
      </PendingButton>
      {offer && (
        <>
          <Text medium size="sm">
            {offer.label} · 平台许可至 {describeTime(offer.expires_at)}
          </Text>
          <div className="grid min-w-0 gap-4 sm:grid-cols-3">
            {offer.capabilities.map((cap) => (
              <Label key={cap}>
                <Switch
                  disabled={cap === "read" || client.busy}
                  checked={selected.includes(cap)}
                  onCheckedChange={(on) =>
                    setSelected(on ? [...selected, cap] : selected.filter((c) => c !== cap))
                  }
                />
                {capabilityNames[cap]}
              </Label>
            ))}
          </div>
          <LabeledInput
            label="渠道授权截止（本地时间）"
            type="datetime-local"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
          <Text size="sm" muted>
            本次授权不直接发送。同步条件、岗位、确认过的消息、文件标识及渠道回执在简序账号内保留{" "}
            {days} 天。可提前暂停、撤销和清理。外发需另行逐项核对并确认费用。
          </Text>
          <div className="flex flex-wrap gap-2">
            {missingVerification && (
              <Text size="sm" role="status">
                外发需同时允许查证原操作。也可以保留只读授权。
              </Text>
            )}
            <PendingButton
              busy={client.busy}
              disabled={!end || missingVerification}
              onClick={() =>
                void client.update(() =>
                  grantBoss({
                    policy: offer.policy,
                    capabilities: selected,
                    expires_at: new Date(end).toISOString(),
                    retention_days: days,
                    consent: true,
                  })
                )
              }
            >
              确认授权并同意留存
            </PendingButton>
            <Button variant="ghost" onClick={() => setOffer(undefined)}>
              取消授权
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export interface SelectedPosting {
  ref: string;
  id: string;
  version: number;
  recipient: string;
}
export interface SearchProps {
  client: BossClient;
  session: API.BossSession;
  filters: API.BossFilters;
  onFilters: (filters: API.BossFilters) => void;
  onChoose: (job: Job, selected: SelectedPosting) => void;
  dirty: boolean;
}
function Schedule({
  client,
  session,
  filters,
}: Pick<SearchProps, "client" | "session" | "filters">) {
  const [zone, setZone] = useState(
    () => session.zone || Intl.DateTimeFormat().resolvedOptions().timeZone
  );
  const [at, setAt] = useState(session.daily_time ?? "09:30");
  const [end, setEnd] = useState(() =>
    localMinute(new Date(session.schedule_end ?? session.expires_at))
  );
  const [preview, setPreview] = useState<string>();
  const [issue, setIssue] = useState("");
  function review() {
    const until = new Date(end);
    const next = nextOccurrence(new Date(), zone, at, until);
    if (next === undefined) return setIssue("请核对时区、时刻和本地停止日期。");
    if (until > new Date(session.expires_at)) return setIssue("停止日期不能晚于渠道授权期限。");
    if (!next) return setIssue("停止前没有可执行的筛选时刻，请调整时间。");
    setIssue("");
    setPreview(next.toISOString());
  }

  return (
    <Disclosure title={session.daily_time ? "调整每日筛选" : "设置每日筛选"}>
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <TextField label="筛选时区" value={zone} max={64} onChange={setZone} />
        <LabeledInput
          label="每日筛选时刻"
          type="time"
          value={at}
          onChange={(event) => setAt(event.target.value)}
        />
        <LabeledInput
          label="停止日期（本地时间）"
          type="datetime-local"
          value={end}
          onChange={(event) => setEnd(event.target.value)}
        />
      </div>
      <Text muted size="sm">
        沿用最近一次同步的整组条件。新增岗位只供审核，定时筛选不会发消息或简历。
      </Text>
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={!at || !zone || !end || client.busy}
        onClick={review}
      >
        核对日程
      </Button>
      {issue && <Text role="alert">{issue}</Text>}
      {preview && (
        <ConfirmDialog
          title="启用每日筛选？"
          description={`按 ${zone} 每日 ${at} 查询「${publicQuery(filters)}」。首次筛选为本地时间 ${describeTime(preview)}，到本地时间 ${describeTime(end)} 截止。新岗位需要单独核对。`}
          confirmLabel="确认每日筛选"
          busy={client.busy}
          onDismiss={() => setPreview(undefined)}
          onConfirm={async () => {
            await client.update(() =>
              scheduleBoss({
                ...controlOf(session),
                filters,
                zone,
                daily_time: at,
                first_run: preview,
                until: new Date(end).toISOString(),
                consent: true,
              })
            );
            setPreview(undefined);
          }}
        />
      )}
    </Disclosure>
  );
}
const tiers = { priority: "优先看", check: "待核实", excluded: "排除" };

export function BossSearch({ client, session, filters, onFilters, onChoose, dirty }: SearchProps) {
  const [sync, setSync] = useState(false);
  const [selected, setSelected] = useState<API.BossCandidate>();
  const [limit, setLimit] = useState(12);
  const query = publicQuery(filters);
  const order = { priority: 0, check: 1, excluded: 2 };
  const rows = [...(client.data?.candidates ?? [])].sort(
    (a, b) =>
      Number(b.current) - Number(a.current) || order[a.group] - order[b.group] || b.score - a.score
  );
  const changed = !!session.filters && !filtersEqual(filters, session.filters);
  function choose(item: API.BossCandidate) {
    const { company, team, role, jd, recipient } = item.posting;
    onChoose(
      { company, team, role, jd },
      { ref: item.posting.external_id, id: item.id, version: item.version, recipient }
    );
    setSelected(undefined);
  }
  return (
    <div className="grid min-w-0 gap-3">
      <SectionHeading>同步岗位</SectionHeading>
      <Text size="sm" preserve>
        {query ? "将提交给渠道的检索词 · " + query : "请在「筛选岗位」应用职位、职责或工作地条件。"}
      </Text>
      <Text size="sm" muted>
        其他条件由简序保存并筛选。最近成功同步于 {describeTime(session.last_sync)}。
        {session.last_error && "上次同步未完成或规则已变化，请重新核对。"}
      </Text>
      {session.last_result && (
        <Text muted size="sm" role="status">
          最近一次完整同步 · 新增 {session.last_result.added} · 变更 {session.last_result.updated} ·
          下架 {session.last_result.removed} · 未变化 {session.last_result.unchanged}
          。未再次返回的岗位仅保留历史信息。
        </Text>
      )}
      {changed && (
        <Text role="status" size="sm">
          下方仍为原条件结果。
          {session.daily_time
            ? "请先停止每日筛选再换条件。"
            : "修改同步条件会使未开始的旧确认失效。"}
        </Text>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <PendingButton
          variant="outline"
          busy={client.busy}
          disabled={!query || !!(changed && session.daily_time)}
          onClick={() => setSync(true)}
        >
          按当前条件同步
        </PendingButton>
        {changed && session.filters && (
          <Button
            variant="outline"
            disabled={client.busy}
            onClick={() => session.filters && onFilters(session.filters)}
          >
            沿用上次同步条件
          </Button>
        )}
      </div>
      {session.capabilities.includes("schedule") &&
        session.filters &&
        !changed &&
        !session.last_error && <Schedule client={client} session={session} filters={filters} />}
      {rows.length > 0 && (
        <div className="grid min-w-0 divide-y">
          {rows.slice(0, limit).map((row) => (
            <article key={row.id} className="grid min-w-0 gap-2 py-3">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="grid min-w-0 flex-1 basis-60 gap-1">
                  <Text medium preserve>
                    {[row.posting.company, row.posting.team, row.posting.role]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                  <Text muted size="sm" preserve>
                    {[
                      row.posting.city,
                      row.posting.salary,
                      row.posting.experience,
                      row.posting.education,
                      row.posting.recipient,
                      "v" + row.version,
                      describeTime(row.observed_at),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </div>
                <Badge variant="outline">
                  {!row.current ? "历史快照" : row.posting.active ? tiers[row.group] : "已下架"}
                </Badge>
                <Button
                  variant="outline"
                  disabled={
                    client.busy ||
                    !row.current ||
                    !row.posting.active ||
                    changed ||
                    session.last_error
                  }
                  onClick={() => (dirty ? setSelected(row) : choose(row))}
                >
                  准备此岗
                </Button>
              </div>
              <Disclosure title={row.reasons[0]}>
                <Text preserve>{row.reasons.join(" · ")}</Text>
                <Text preserve>{row.posting.jd}</Text>
                <Text muted size="sm">
                  最近变更 {describeTime(row.changed_at)} ·{" "}
                  {row.group === "priority" ? "仍需本人审核" : "仅供比较，暂不可执行"}
                </Text>
              </Disclosure>
            </article>
          ))}
          {limit < rows.length && (
            <Button variant="ghost" onClick={() => setLimit(limit + 20)}>
              查看更多同步岗位
            </Button>
          )}
        </div>
      )}
      {selected && (
        <ConfirmDialog
          title="切换到同步岗位？"
          description={`即将准备 ${selected.posting.company} · ${selected.posting.team} · ${selected.posting.role}。将替换原岗位、未保存的选段修改、对照和联系草稿。已加入清单的材料保留。`}
          onDismiss={() => setSelected(undefined)}
          onConfirm={() => choose(selected)}
          confirmLabel="确认切换"
        />
      )}
      {sync && (
        <ConfirmDialog
          title="同步并保存这些条件？"
          description={`向渠道查询「${query}」。其余条件仅由简序处理，本人岗位和筛选条件保留至 ${describeTime(session.retention_end)}。岗位或条件变化会取消受影响的待执行项。${session.daily_time ? "当前日程不变。" : ""}`}
          onDismiss={() => setSync(false)}
          busy={client.busy}
          confirmLabel="确认同步"
          onConfirm={async () => {
            await client.update(() => syncBoss({ ...controlOf(session), filters, consent: true }));
            setSync(false);
          }}
        />
      )}
    </div>
  );
}
