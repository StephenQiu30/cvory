"use client";
import { Disclosure } from "@/components/shared/disclosure";
import { Text } from "@/components/ui/typeset";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteCareerRecord,
  listCareerRecords,
  readCareerAttachment,
  saveCareerRecord,
  updateCareerRecord,
} from "@/api/career";
import { assertAccount } from "@/lib/storage/account-drafts";
import { getStoredAuthSession } from "@/lib/auth-session";
import { resumeJsonBackupSchema, type ResumeJsonBackup } from "@/lib/contract/contract";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import { useToast } from "@/components/shared/notifications";
import { PendingButton } from "@/components/shared/pending-button";
import { LabeledInput } from "@/components/shared/form-controls";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/layout/headings";
import { Assistance } from "./assistance";
import { Choice, TextField } from "./fields";

export const states = { prepared: "材料已准备", reported: "本人记录已投", pending: "提交待核实" };
const progressStates = { ...states, contacted: "本人记录仅沟通" };
function localTime(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function progressValid(progress: Progress) {
  return !progress.acted_at || Date.parse(progress.acted_at) <= Date.now();
}
export const defaultProgress = {
  next_action: "",
  responsible: "",
  due: "",
  status: "prepared" as keyof typeof states,
  manual_action: "none" as API.CareerRecord["manual_action"],
  acted_at: undefined as string | undefined,
};
export type Progress = typeof defaultProgress;
export type Opportunity = API.CareerRecord & {
  local?: boolean;
  attachment?: ResumeJsonBackup;
  pending?: { version: number; value: Progress };
};

function progressOf(row: Opportunity): Progress {
  const { status, next_action, responsible, due } = row;
  return {
    status,
    next_action,
    responsible,
    due,
    manual_action: row.manual_action,
    acted_at: row.acted_at,
  };
}

type Change = API.CareerUpdate["operation"] | "delete";

function updateFor(row: Opportunity, operation: Exclude<Change, "delete">): API.CareerUpdate {
  const expected_version = row.version;
  if (operation === "detach") return { operation, expected_version };
  if (operation === "pause") return { operation, expected_version, paused: !row.paused };
  const progress = row.pending?.value ?? progressOf(row);
  return {
    operation,
    expected_version,
    status: progress.status,
    manual_action: progress.manual_action,
    acted_at: progress.acted_at,
    next_action: progress.next_action.trim(),
    responsible: progress.responsible.trim(),
    due: progress.due.trim(),
  };
}

function updateLocal(row: Opportunity, change: API.CareerUpdate): Opportunity {
  const next = { ...row, version: row.version + 1 };
  switch (change.operation) {
    case "pause":
      return { ...next, paused: !row.paused };
    case "detach":
      return { ...next, attachment: undefined, has_attachment: false };
    case "progress": {
      const { due, responsible, next_action } = row;
      const agreements =
        due && due !== change.due
          ? [
              ...row.agreements,
              { due, responsible, next_action, changed_at: new Date().toISOString() },
            ]
          : row.agreements;
      return {
        ...next,
        agreements,
        status: change.status ?? row.status,
        manual_action: change.manual_action ?? row.manual_action,
        acted_at: change.acted_at,
        due: change.due ?? due,
        responsible: change.responsible ?? responsible,
        next_action: change.next_action ?? next_action,
      };
    }
  }
}
export type Opportunities = ReturnType<typeof useOpportunities>;

export function useOpportunities(owner: string | undefined, enabled: boolean) {
  const [rows, setRows] = useState<Opportunity[]>([]);
  const [days, setDays] = useState(0);
  const [loaded, setLoaded] = useState(!owner);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const revision = useRef(0);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!owner) return;
      const request = ++revision.current;
      try {
        const result = await listCareerRecords({ signal });
        if (signal?.aborted || request !== revision.current) return;
        assertAccount(owner);
        setRows((items) => {
          const edits = new Map(
            items.filter((r) => !r.local && r.pending).map((r) => [r.record_id, r.pending])
          );
          return [
            ...items.filter((r) => r.local),
            ...result.items.map((r) => ({ ...r, pending: edits.get(r.record_id) })),
          ];
        });
        setDays(result.retention_days);
        setLoaded(true);
        setFailed(false);
      } catch {
        if (!signal?.aborted && request === revision.current) setFailed(true);
      }
    },
    [owner]
  );
  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load(controller.signal);
    });
    const refresh = () => void load(controller.signal);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [load]);
  useEffect(() => {
    const expiries = rows.filter((r) => !r.local).map((r) => Date.parse(r.expires_at));
    if (!expiries.length) return;
    const timer = setTimeout(
      () =>
        setRows((items) => items.filter((r) => r.local || Date.parse(r.expires_at) > Date.now())),
      Math.max(1, Math.min(2147483647, Math.min(...expiries) - Date.now()))
    );
    return () => clearTimeout(timer);
  }, [rows]);
  async function save(
    id: string,
    packet: API.CareerPacket,
    progress: Progress,
    cloud: boolean,
    attachment?: ResumeJsonBackup
  ) {
    if (busy) return false;
    if (!progressValid(progress)) {
      toast.error("实际发生时间不能晚于现在");
      return false;
    }
    setBusy(true);
    try {
      if (cloud && (!days || !owner || getStoredAuthSession()?.user.id !== owner)) return false;
      const row: Opportunity = cloud
        ? await saveCareerRecord({
            record_id: id,
            retain: true,
            retention_days: days,
            packet,
            paused: false,
            ...progress,
          })
        : {
            record_id: id,
            version: 1,
            packet,
            paused: false,
            ...progress,
            created_at: new Date().toISOString(),
            expires_at: "",
            has_attachment: !!attachment,
            channel_confirmed: false,
            agreements: [],
            attachment,
            local: true,
          };
      if (owner) assertAccount(owner);
      revision.current += 1;
      setRows((items) => [row, ...items.filter((item) => item.record_id !== row.record_id)]);
      toast.success(
        cloud ? "已保存到我的机会" : "已加入本页临时记录",
        "没有向招聘方发送消息或简历。"
      );
      return true;
    } catch {
      toast.error("暂未确认保存结果", "请核对附件版本和机会列表，原有内容仍在。");
      await load();
      return false;
    } finally {
      setBusy(false);
    }
  }
  function edit(row: Opportunity, value?: Progress) {
    setRows((items) =>
      items.map((item) =>
        item.record_id === row.record_id && item.version === row.version
          ? { ...item, pending: value ? { version: row.version, value } : undefined }
          : item
      )
    );
  }
  async function change(row: Opportunity, action: Change) {
    if (action === "progress" && row.pending && !progressValid(row.pending.value)) {
      toast.error("实际发生时间不能晚于现在");
      return false;
    }
    if (busy || (action === "progress" && row.pending && row.pending.version !== row.version))
      return false;
    setBusy(true);
    const id = row.record_id;
    try {
      if (owner) assertAccount(owner);
      if (action === "delete") {
        if (!row.local) await deleteCareerRecord({ record_id: id, expected_version: row.version });
        revision.current += 1;
        setRows((items) => items.filter((item) => item.record_id !== id));
        toast.success("机会和关联快照已删除");
      } else {
        const body = updateFor(row, action);
        const updated = row.local
          ? updateLocal(row, body)
          : await updateCareerRecord({ record_id: id }, body);
        if (owner) assertAccount(owner);
        revision.current += 1;
        setRows((items) =>
          items.map((item) => {
            if (item.record_id !== id || item.version > updated.version) return item;
            // Only our own successful independent change may advance an unsaved draft.
            const pending = action === "progress" ? undefined : item.pending;
            return {
              ...updated,
              pending:
                pending?.version === row.version
                  ? { ...pending, version: updated.version }
                  : pending,
            };
          })
        );
        toast.success(
          action === "detach"
            ? "已移除当时的简历快照"
            : action === "pause"
              ? updated.paused
                ? "已暂停待办"
                : "已恢复待办"
              : "已更新跟进记录"
        );
      }
      return true;
    } catch {
      toast.error("机会可能已变化", "请刷新后重新核对。");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    rows,
    days,
    loaded,
    load,
    failed,
    busy,
    save,
    edit,
    change,
    owner,
    agentOwner: enabled ? owner : undefined,
  };
}

export function ProgressFields({
  value,
  onChange,
  disabled,
}: {
  disabled?: boolean;
  value: Progress;
  onChange: (progress: Progress) => void;
}) {
  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Choice
        label="状态依据"
        disabled={disabled}
        value={value.manual_action === "contacted" ? "contacted" : value.status}
        options={Object.entries(progressStates).map(([key, label]) => ({ value: key, label }))}
        onChange={(key) =>
          onChange({
            ...value,
            status: key === "contacted" ? "prepared" : (key as Progress["status"]),
            manual_action:
              key === "contacted"
                ? "contacted"
                : key === "reported"
                  ? "submitted"
                  : key === "pending"
                    ? "uncertain"
                    : "none",
            acted_at: undefined,
          })
        }
      />
      {value.manual_action !== "none" && (
        <LabeledInput
          label="实际发生时间（本地时间，未知可留空）"
          disabled={disabled}
          type="datetime-local"
          value={localTime(value.acted_at)}
          onChange={(e) => {
            const raw = e.target.value;
            if (!raw || Number.isFinite(Date.parse(raw)))
              onChange({ ...value, acted_at: raw ? new Date(raw).toISOString() : undefined });
          }}
        />
      )}
      <TextField
        label="下一步"
        max={500}
        placeholder="例如，确认下次面试时间"
        disabled={disabled}
        value={value.next_action}
        onChange={(next_action) => onChange({ ...value, next_action })}
      />
      <TextField
        label="由谁跟进"
        max={80}
        disabled={disabled}
        value={value.responsible}
        onChange={(responsible) => onChange({ ...value, responsible })}
      />
      <TextField
        label="约定时间"
        max={80}
        placeholder="未知可留空"
        disabled={disabled}
        value={value.due}
        onChange={(due) => onChange({ ...value, due })}
      />
    </div>
  );
}

export function PacketReview({ packet }: { packet: API.CareerPacket }) {
  return (
    <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm wrap-anywhere whitespace-pre-wrap">
      <Text as="dt" muted>
        目标
      </Text>
      <Text as="dd">
        {[packet.company, packet.team, packet.role].filter(Boolean).join(" · ") ||
          "未填写公司和岗位"}
      </Text>
      {packet.boss_target && (
        <>
          <Text as="dt" muted>
            岗位编号
          </Text>
          <Text as="dd">
            {
              { manual: "本人表格", browser: "网页观察", channel: "渠道同步" }[
                packet.boss_target.source
              ]
            }{" "}
            · {packet.boss_target.ref}
          </Text>
        </>
      )}
      <Text as="dt" muted>
        收件方
      </Text>
      <Text as="dd">{packet.recipient || "待核实"}</Text>
      <Text as="dt" muted>
        渠道
      </Text>
      <Text as="dd">{packet.channel || "待核实"}</Text>
      <Text as="dt" muted>
        正文
      </Text>
      <Text as="dd">{packet.message || "尚未填写"}</Text>
      {packet.excerpt && (
        <>
          <Text as="dt" muted>
            经历依据
          </Text>
          <Text as="dd">{packet.excerpt}</Text>
        </>
      )}
    </dl>
  );
}

function RecordDetails({ row, store }: { row: Opportunity; store: Opportunities }) {
  const { paused, packet, pending } = row;
  const progress = pending?.value ?? progressOf(row);
  const conflict = !!pending && pending.version !== row.version;
  const [attachment, setAttachment] = useState(row.attachment);
  const [loading, setLoading] = useState(false);
  const [action, setAction] = useState<"delete" | "detach">();
  const toast = useToast();
  async function open() {
    setLoading(true);
    try {
      const snapshot = await readCareerAttachment({ record_id: row.record_id });
      if (store.owner) assertAccount(store.owner);
      setAttachment(resumeJsonBackupSchema.parse(snapshot));
    } catch {
      toast.error("当时的附件无法取回", "不会用当前简历替代，请刷新机会列表。");
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="grid min-w-0 gap-4 pt-4 text-sm">
      <Text muted>
        建档于 {new Date(row.created_at).toLocaleString()} ·{" "}
        {row.local
          ? "仅本页，刷新即清空"
          : "保留至 " + new Date(row.expires_at).toLocaleDateString()}
      </Text>
      {row.manual_action !== "none" && (
        <Text size="sm">
          {row.manual_action === "contacted" ? progressStates.contacted : states[row.status]} ·{" "}
          {row.acted_at ? new Date(row.acted_at).toLocaleString() : "发生时间未填写"}
        </Text>
      )}
      <PacketReview packet={packet} />
      {packet.jd && (
        <Disclosure title="当时的岗位描述">
          <Text preserve className="pt-2">
            {packet.jd}
          </Text>
        </Disclosure>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {row.has_attachment ? (
          <>
            <Text as="span">当时附件 · v{packet.expected_version}</Text>
            {attachment ? (
              <>
                <Text as="span" className="wrap-anywhere">
                  {attachment.title}
                </Text>
                <ResumeExportButton
                  snapshot={attachment}
                  fileName={attachment.title + "-v" + packet.expected_version}
                />
              </>
            ) : (
              <PendingButton variant="outline" onClick={open} busy={loading}>
                取回当时附件
              </PendingButton>
            )}
            <Button variant="ghost" onClick={() => setAction("detach")}>
              移除附件
            </Button>
          </>
        ) : (
          <Text as="span" muted>
            {packet.resume_id ? "原附件已移除，不会替换为当前稿。" : "未留存附件。"}
          </Text>
        )}
      </div>
      {!!row.agreements.length && (
        <Disclosure title="改期前的约定">
          {row.agreements.map((item, i) => (
            <Text key={i} className="wrap-anywhere">
              {[item.due, item.next_action, item.responsible].filter(Boolean).join(" · ")}
              {" · "}于 {new Date(item.changed_at).toLocaleString()} 更改
            </Text>
          ))}
        </Disclosure>
      )}
      {pending && (
        <div className="grid justify-items-start gap-2">
          {conflict ? (
            <Text role="alert">
              云端有新版本。下方保留了你的输入，请先复制需要的部分，再载入最新进度。
            </Text>
          ) : (
            <Text muted size="sm">
              进度尚未保存。暂停待办和移除附件不会提交这些修改。
            </Text>
          )}
          <Button variant="ghost" disabled={store.busy} onClick={() => store.edit(row)}>
            {conflict ? "舍弃草稿并载入最新进度" : "放弃进度修改"}
          </Button>
        </div>
      )}
      <ProgressFields
        value={progress}
        disabled={store.busy || conflict}
        onChange={(value) => store.edit(row, value)}
      />
      <div className="flex flex-wrap gap-2">
        <PendingButton
          busy={store.busy}
          disabled={!pending || conflict}
          onClick={() => void store.change(row, "progress")}
        >
          保存跟进
        </PendingButton>
        <Button
          variant="outline"
          disabled={store.busy}
          onClick={() => void store.change(row, "pause")}
        >
          {paused ? "恢复待办" : "暂停待办"}
        </Button>
        <Button variant="ghost" onClick={() => setAction("delete")}>
          删除记录
        </Button>
      </div>
      <Assistance
        owner={store.agentOwner}
        input={{
          capability: "followup",
          source: packet.message,
          context: [packet.role, progress.next_action, progress.responsible, progress.due]
            .filter(Boolean)
            .join(" · "),
        }}
        scope={row.record_id}
      />
      {action && (
        <ConfirmDialog
          destructive
          title={action === "delete" ? "删除这次机会记录？" : "移除这份历史附件？"}
          description="移除后无法取回。独立的岗位副本、已下载文件和外部记录不受影响。"
          onDismiss={() => setAction(undefined)}
          busy={store.busy}
          onConfirm={() => void store.change(row, action)}
        />
      )}
    </div>
  );
}

export function Reminders({ store }: { store: Opportunities }) {
  const pending = store.rows.filter((row) => !row.paused && (row.next_action || row.due));
  return (
    <div className="grid min-w-0 gap-3">
      <SectionHeading>待跟进 · {pending.length}</SectionHeading>
      {pending.map((row) => (
        <div
          key={row.record_id}
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm"
        >
          <Text as="span" className="min-w-0 wrap-anywhere">
            {[
              row.packet.company,
              row.packet.team,
              row.packet.role,
              row.next_action,
              row.responsible,
              row.due,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          <Button
            variant="outline"
            size="sm"
            disabled={store.busy}
            onClick={() => void store.change(row, "pause")}
          >
            暂停这项
          </Button>
        </div>
      ))}
    </div>
  );
}

export function History({ store, nextJob }: { store: Opportunities; nextJob: () => void }) {
  const [query, setQuery] = useState("");
  const rows = store.rows.filter(({ packet: p }) =>
    [p.company, p.team, p.role].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  return (
    <>
      <Reminders store={store} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-48">
          <TextField label="查找公司、团队或岗位" value={query} onChange={setQuery} />
        </div>
        {store.owner && (
          <Button className="mobile-control" variant="outline" onClick={() => void store.load()}>
            刷新记录
          </Button>
        )}
        <Button className="mobile-control" onClick={nextJob}>
          准备另一个岗位
        </Button>
      </div>
      {store.failed && <Text role="alert">暂时无法载入账号记录，请检查网络后刷新。</Text>}
      {!rows.length && (
        <Text muted size="sm">
          {query ? "没有符合条件的记录。" : "暂无记录。可以在投递准备里留存本次材料。"}
        </Text>
      )}
      {rows.map((row) => (
        <Card key={row.record_id} className="min-w-0">
          <CardContent>
            <Disclosure
              keepMounted
              title={
                <>
                  {[row.packet.company, row.packet.team, row.packet.role]
                    .filter(Boolean)
                    .join(" · ")}
                  <Badge variant="secondary">
                    {row.manual_action === "contacted"
                      ? progressStates.contacted
                      : states[row.status]}
                  </Badge>
                  {row.channel_confirmed && <Badge>渠道已确认</Badge>}
                  {row.local ? "本页临时" : ""}
                  {row.paused ? " 已暂停" : ""}
                </>
              }
            >
              <RecordDetails key={row.version} row={row} store={store} />
            </Disclosure>
          </CardContent>
        </Card>
      ))}
    </>
  );
}
