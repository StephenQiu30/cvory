"use client";
import { Disclosure } from "@/components/shared/disclosure";
import { Text } from "@/components/ui/typeset";
import { useCallback, useEffect, useState } from "react";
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
import { ConfirmDialog } from "@/components/shared/dialogs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/layout/headings";
import { Assistance } from "./assistance";
import { Choice, TextField } from "./fields";

export const states = { prepared: "材料已准备", reported: "本人记录已投", pending: "提交待核实" };
export const defaultProgress = {
  next_action: "",
  responsible: "",
  due: "",
  paused: false,
  status: "prepared" as keyof typeof states,
};
export type Progress = typeof defaultProgress;
export type Opportunity = API.CareerRecord & { local?: boolean; attachment?: ResumeJsonBackup };
export type Opportunities = ReturnType<typeof useOpportunities>;

export function useOpportunities(owner: string | undefined, enabled: boolean) {
  const [rows, setRows] = useState<Opportunity[]>([]);
  const [days, setDays] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!owner) return;
      try {
        const result = await listCareerRecords({ signal });
        if (signal?.aborted) return;
        assertAccount(owner);
        setRows((items) => [...items.filter((r) => r.local), ...result.items]);
        setDays(result.retention_days);
        setFailed(false);
      } catch {
        if (!signal?.aborted) setFailed(true);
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
    setBusy(true);
    try {
      if (cloud && (!days || !owner || getStoredAuthSession()?.user.id !== owner)) return false;
      const row: Opportunity = cloud
        ? await saveCareerRecord({
            record_id: id,
            retain: true,
            retention_days: days,
            packet,
            ...progress,
          })
        : {
            record_id: id,
            version: 1,
            packet,
            ...progress,
            created_at: new Date().toISOString(),
            expires_at: "",
            has_attachment: !!attachment,
            channel_confirmed: false,
            attachment,
            local: true,
          };
      if (owner) assertAccount(owner);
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
  async function change(
    row: Opportunity,
    progress: Progress,
    action: "update" | "delete" | "detach"
  ) {
    if (busy) return false;
    setBusy(true);
    const id = row.record_id;
    try {
      if (owner) assertAccount(owner);
      if (action === "delete") {
        if (!row.local) await deleteCareerRecord({ record_id: id, expected_version: row.version });
        setRows((items) => items.filter((item) => item.record_id !== id));
        toast.success("机会和关联快照已删除");
      } else {
        const detach = action === "detach";
        const updated = row.local
          ? {
              ...row,
              ...progress,
              version: row.version + 1,
              ...(detach ? { attachment: undefined, has_attachment: false } : {}),
            }
          : await updateCareerRecord(
              { record_id: id },
              { ...progress, expected_version: row.version, remove_attachment: detach }
            );
        setRows((items) => items.map((item) => (item.record_id === id ? updated : item)));
        toast.success(detach ? "已移除当时的简历快照" : "已更新跟进记录");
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
    load,
    failed,
    busy,
    save,
    change,
    owner,
    agentOwner: enabled ? owner : undefined,
  };
}

export function ProgressFields({
  value,
  onChange,
}: {
  value: Progress;
  onChange: (progress: Progress) => void;
}) {
  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Choice
        label="状态依据"
        value={value.status}
        options={Object.entries(states).map(([key, label]) => ({ value: key, label }))}
        onChange={(status) => onChange({ ...value, status: status as Progress["status"] })}
      />
      <TextField
        label="下一步"
        max={500}
        placeholder="例如，确认下次面试时间"
        value={value.next_action}
        onChange={(next_action) => onChange({ ...value, next_action })}
      />
      <TextField
        label="由谁跟进"
        max={80}
        value={value.responsible}
        onChange={(responsible) => onChange({ ...value, responsible })}
      />
      <TextField
        label="约定时间"
        max={80}
        placeholder="未知可留空"
        value={value.due}
        onChange={(due) => onChange({ ...value, due })}
      />
    </div>
  );
}

export function PacketReview({ packet }: { packet: API.CareerPacket }) {
  return (
    <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm wrap-anywhere whitespace-pre-wrap">
      <dt className="text-muted-foreground">目标</dt>
      <dd>
        {[packet.company, packet.team, packet.role].filter(Boolean).join(" · ") ||
          "未填写公司和岗位"}
      </dd>
      <dt className="text-muted-foreground">收件方</dt>
      <dd>{packet.recipient || "待核实"}</dd>
      <dt className="text-muted-foreground">渠道</dt>
      <dd>{packet.channel || "待核实"}</dd>
      <dt className="text-muted-foreground">正文</dt>
      <dd>{packet.message || "尚未填写"}</dd>
      {packet.excerpt && (
        <>
          <dt className="text-muted-foreground">经历依据</dt>
          <dd>{packet.excerpt}</dd>
        </>
      )}
    </dl>
  );
}

function RecordDetails({ row, store }: { row: Opportunity; store: Opportunities }) {
  const { next_action, responsible, due, status, paused, packet } = row;
  const [progress, setProgress] = useState<Progress>({
    next_action,
    responsible,
    due,
    status,
    paused,
  });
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
        {new Date(row.created_at).toLocaleString()} ·{" "}
        {row.local
          ? "仅本页，刷新即清空"
          : "保留至 " + new Date(row.expires_at).toLocaleDateString()}
      </Text>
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
      <ProgressFields value={progress} onChange={setProgress} />
      <div className="flex flex-wrap gap-2">
        <PendingButton busy={store.busy} onClick={() => void store.change(row, progress, "update")}>
          保存跟进
        </PendingButton>
        <Button
          variant="outline"
          disabled={store.busy}
          onClick={() => void store.change(row, { ...progress, paused: !paused }, "update")}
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
          onConfirm={() => void store.change(row, progress, action)}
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
            onClick={() =>
              void store.change(
                row,
                {
                  next_action: row.next_action,
                  responsible: row.responsible,
                  due: row.due,
                  status: row.status,
                  paused: true,
                },
                "update"
              )
            }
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
                    {row.channel_confirmed ? "渠道已确认" : states[row.status]}
                  </Badge>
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
