"use client";
import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { Disclosure } from "@/components/shared/disclosure";
import { useToast } from "@/components/shared/notifications";
import { Badge } from "@/components/ui/badge";
import { Text } from "@/components/ui/typeset";
import { Button } from "@/components/ui/button";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import { SectionHeading } from "@/components/layout/headings";
import type { ResumeJsonBackup } from "@/lib/contract/contract";
import { CopyButton, TextField } from "./fields";
import { defaultProgress, PacketReview, type Opportunities } from "./opportunities";
import type { Materials } from "./use-materials";

export interface PacketItem {
  id: string;
  packet: API.CareerPacket;
  attachment?: ResumeJsonBackup;
  segments: { text: string }[];
  listingId?: string;
  listingVersion?: number;
}

export function useApplicationList() {
  const [items, setItems] = useState<PacketItem[]>([]);
  const [editing, setEditing] = useState<Record<string, API.CareerPacket | undefined>>({});
  function setDraft(id: string, packet?: API.CareerPacket) {
    setEditing((previous) => ({ ...previous, [id]: packet }));
  }
  const toast = useToast();
  function add(item: Omit<PacketItem, "id">) {
    if (
      items.some(
        (row) =>
          row.listingId === item.listingId &&
          row.listingVersion === item.listingVersion &&
          JSON.stringify(row.packet) === JSON.stringify(item.packet)
      )
    ) {
      toast.info("相同的岗位材料已在清单中");
      return;
    }
    const entry = { ...item, id: crypto.randomUUID() };
    setItems((previous) => [entry, ...previous]);
    toast.success("已加入投递清单", "只在本页保留，尚未发送。");
  }
  function remove(id: string) {
    setItems((current) => current.filter((row) => row.id !== id));
  }
  function edit(id: string, packet: API.CareerPacket) {
    const revision = crypto.randomUUID();
    setItems((current) =>
      current.map((row) =>
        row.id === id
          ? {
              ...row,
              packet:
                packet.channel === "BOSS 直聘" ? packet : { ...packet, boss_target: undefined },
              id: revision,
              attachment: packet.resume_id ? row.attachment : undefined,
              segments: packet.resume_id ? row.segments : [],
            }
          : row
      )
    );
  }
  return { items, add, remove, edit, editing, setDraft };
}
export type ApplicationList = ReturnType<typeof useApplicationList>;
export function protectedPacket(item: PacketItem, m: Materials) {
  return (
    m.isPrivate(item.packet.message) ||
    m.isPrivate(item.packet.excerpt) ||
    (!!item.attachment && m.restricted(item.packet.resume_id, item.segments))
  );
}
function PreparedItem({
  row,
  list,
  store,
  m,
}: {
  row: PacketItem;
  list: ApplicationList;
  store: Opportunities;
  m: Materials;
}) {
  const { packet, attachment, id } = row;
  const draft = list.editing[id];
  const setDraft = (value?: API.CareerPacket) => list.setDraft(id, value);
  const [action, setAction] = useState<"delete" | "save">();
  const blocked = protectedPacket(row, m);
  const duplicate =
    !!packet.recipient.trim() &&
    list.items.some(
      (item) =>
        item.id !== id &&
        item.packet.channel.trim() === packet.channel.trim() &&
        item.packet.recipient.trim().toLowerCase() === packet.recipient.trim().toLowerCase()
    );
  const gap = [
    !packet.channel.trim() && "渠道",
    !packet.recipient.trim() && "收件方",
    !attachment && "附件",
  ].filter(Boolean);
  const saved = store.rows.some((item) => item.record_id === id);
  async function save(cloud: boolean) {
    if (blocked || !!draft || saved) return;
    await store.save(id, packet, defaultProgress, cloud, attachment);
    setAction(undefined);
  }
  return (
    <Disclosure
      title={
        <>
          {[packet.company, packet.team, packet.role].filter(Boolean).join(" · ")}
          <Badge variant="outline">{blocked ? "需重审" : saved ? "已记录" : "材料已准备"}</Badge>
          {duplicate && <Badge variant="secondary">同一收件方有多岗</Badge>}
        </>
      }
      keepMounted
    >
      {draft ? (
        <div className="grid min-w-0 gap-3">
          <TextField
            label="清单渠道"
            value={draft.channel}
            max={80}
            onChange={(channel) => setDraft({ ...draft, channel })}
          />
          <TextField
            label="清单收件方"
            value={draft.recipient}
            max={160}
            onChange={(recipient) => setDraft({ ...draft, recipient })}
          />
          <TextField
            label="清单消息"
            value={draft.message}
            rows={4}
            onChange={(message) => setDraft({ ...draft, message })}
          />
          {draft.resume_id && (
            <Button
              variant="outline"
              onClick={() => setDraft({ ...draft, resume_id: "", expected_version: 0 })}
            >
              不再附带这份简历
            </Button>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDraft(undefined)}>
              取消修改
            </Button>
            <Button
              disabled={!draft.message.trim() || m.isPrivate(draft.message)}
              onClick={() => {
                list.edit(id, draft);
                setDraft(undefined);
              }}
            >
              保存本项
            </Button>
          </div>
        </div>
      ) : (
        <>
          {blocked ? (
            <Text role="alert">这项材料含已标记的保密内容，请先核对公开范围或移出后重新准备。</Text>
          ) : (
            <>
              <PacketReview packet={packet} />
              {!!gap.length && (
                <Text size="sm" muted>
                  还可补充 {gap.join("、")}。只询问时可不附简历。
                </Text>
              )}
              {attachment && (
                <Text size="sm" preserve>
                  简序文件 · {attachment.title} · v{packet.expected_version}
                  。平台附件及在线简历请另行核对。
                </Text>
              )}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {!blocked && (
              <>
                <CopyButton text={packet.message} label="复制本项消息" />
                {attachment && <ResumeExportButton snapshot={attachment} />}
                <Button variant="outline" disabled={store.busy} onClick={() => setDraft(packet)}>
                  修改本项
                </Button>
                {!saved && (
                  <Button variant="outline" disabled={store.busy} onClick={() => void save(false)}>
                    加入本页跟进
                  </Button>
                )}
                {!saved && store.days > 0 && (
                  <Button variant="outline" disabled={store.busy} onClick={() => setAction("save")}>
                    留存本项
                  </Button>
                )}
              </>
            )}
            <Button variant="ghost" disabled={store.busy} onClick={() => setAction("delete")}>
              移出清单
            </Button>
          </div>
        </>
      )}
      {action === "delete" && (
        <ConfirmDialog
          destructive
          title="移出这份材料？"
          description="只移除本页清单项。已有岗位副本、跟进记录和已确认的独立任务不受影响。"
          confirmLabel="确认移出"
          onConfirm={() => list.remove(id)}
          onDismiss={() => setAction(undefined)}
        />
      )}
      {action === "save" && (
        <ConfirmDialog
          title="将这项材料留存在账号内？"
          description={`保留 ${store.days} 天，含岗位、已选编号与来源、收件方、正文、经历依据${attachment ? "及当时可见的附件快照" : ""}。可在跟进中提前删除。不会发送申请。`}
          confirmLabel="确认留存"
          busy={store.busy}
          onConfirm={() => void save(true)}
          onDismiss={() => setAction(undefined)}
        />
      )}
    </Disclosure>
  );
}

export function PreparedList({
  list,
  store,
  m,
}: {
  list: ApplicationList;
  store: Opportunities;
  m: Materials;
}) {
  if (!list.items.length) return null;
  return (
    <section className="grid min-w-0 gap-3">
      <div className="flex items-center gap-2">
        <ClipboardList className="size-4" />
        <SectionHeading>投递清单 · {list.items.length}</SectionHeading>
      </div>
      <Text muted size="sm">
        仅本页保留。复制或下载后，请到相应平台操作并在跟进中补记。清单中的材料不会自动发出。
      </Text>
      <div className="grid min-w-0 divide-y">
        {list.items.map((row) => (
          <PreparedItem key={row.id} row={row} list={list} store={store} m={m} />
        ))}
      </div>
    </section>
  );
}
