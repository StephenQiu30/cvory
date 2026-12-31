"use client";
import { Disclosure } from "@/components/shared/disclosure";
import { Text } from "@/components/ui/typeset";
import { useLayoutEffect, useRef, useState } from "react";
import { Mail, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PendingButton } from "@/components/shared/pending-button";
import { useToast } from "@/components/shared/notifications";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { SectionHeading } from "@/components/layout/headings";
import { MarkdownQuickCreate } from "@/components/templates/markdown-quick-create";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import { resumeJsonBackupSchema, type ResumeJsonBackup } from "@/lib/contract/contract";
import { prepareContact, unsupportedNumbers } from "@/lib/storage/career";
import { Assistance } from "./assistance";
import { TextField, Choice, CopyButton } from "./fields";
import { defaultProgress, PacketReview, ProgressFields, type Opportunities } from "./opportunities";
import type { Job } from "./preparation";
import type { Materials } from "./use-materials";
import type { ApplicationList } from "./application-list";
import { BossLink } from "./boss-panel";

export const emptyContact = {
  recipient: "",
  channel: "",
  ask: true,
  message: null as string | null,
  progress: defaultProgress,
  attachment: undefined as ResumeJsonBackup | undefined,
};
export type Contact = typeof emptyContact;
function fromBossChannel(channel: string) {
  return /直聘|boss/i.test(channel);
}

export function ContactPanel({
  m,
  job,
  need,
  store,
  value,
  onChange,
  onSaved,
  back,
  list,
  bossTarget,
  listingId,
  listingVersion,
}: {
  m: Materials;
  job: Job;
  need: string;
  store: Opportunities;
  value: Contact;
  onChange: (patch: Partial<Contact>) => void;
  onSaved: () => void;
  back: () => void;
  list: ApplicationList;
  bossTarget?: API.CareerPacket["boss_target"];
  listingId?: string;
  listingVersion?: number;
}) {
  const toast = useToast();
  const { attachment } = value;
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [id, setId] = useState("");
  const ask = value.ask || !m.allowed;
  const fact = ask ? "" : m.fact;
  const draft = value.message ?? prepareContact(job.role, need, fact.replace(/^[-*# ]+/, ""), ask);
  const packet: API.CareerPacket = {
    ...job,
    ...(bossTarget && value.channel === "BOSS 直聘" ? { boss_target: bossTarget } : {}),
    channel: value.channel,
    recipient: value.recipient,
    message: draft,
    excerpt: fact,
    resume_id: attachment ? (m.document?.resume_id ?? "") : "",
    expected_version: attachment ? (m.document?.version ?? 0) : 0,
  };
  const intro = [job.company, job.team, job.role].filter(Boolean).join(" · ");
  const missing = [
    !job.company.trim() && "公司",
    !job.role.trim() && "岗位",
    !value.channel.trim() && "渠道",
    !value.recipient.trim() && "收件方",
    !draft.trim() && "正文",
    !attachment && "附件",
  ].filter(Boolean);
  const unsupported = unsupportedNumbers([fact, need, job.role].join(" "), draft);
  const tooLong = [job.jd, fact, draft].some((text) => text.length > 4000);
  const canSave =
    !loading &&
    !!job.company.trim() &&
    !!job.role.trim() &&
    !!draft.trim() &&
    !tooLong &&
    !m.isPrivate(draft);
  function change(patch: Partial<Contact>) {
    onChange(patch);
    setId("");
  }
  async function attach() {
    setLoading(true);
    try {
      const detail = await m.checkAttachment();
      if (!mounted.current) return;
      if (!detail) {
        toast.error("附件有新版本", "请回到经历与岗位重新核对。");
        return;
      }
      change({
        attachment: resumeJsonBackupSchema.parse({
          title: detail.title,
          template_id: detail.template_id,
          content: detail.content,
          contract_version: detail.contract_version,
        }),
      });
    } catch {
      toast.error("未能核对附件", "请刷新稿件后再试。");
    } finally {
      setLoading(false);
    }
  }
  async function save(cloud: boolean) {
    const key = id || crypto.randomUUID();
    setId(key);
    if (await store.save(key, packet, value.progress, cloud, attachment)) {
      setConfirm(false);
      onSaved();
    } else setConfirm(false);
  }
  const email = /^[^\s@?&#:]+@[^\s@?&#:]+\.[^\s@?&#:]+$/.test(value.recipient.trim());
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeading>{intro || "尚未选择岗位"}</SectionHeading>
        <Button variant="outline" onClick={back}>
          更换岗位或经历
        </Button>
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <TextField
          label="渠道"
          placeholder="例如，邮件或招聘平台"
          value={value.channel}
          max={80}
          onChange={(channel) => change({ channel })}
        />
        <TextField
          label="收件方"
          placeholder="招聘方称呼或邮箱"
          value={value.recipient}
          max={160}
          onChange={(recipient) => change({ recipient })}
        />
      </div>
      <Choice
        label="联系目的"
        value={ask ? "ask" : "greet"}
        options={[
          { value: "ask", label: "先确认要求，不引用经历" },
          ...(m.allowed && m.fact ? [{ value: "greet", label: "引用已核实的本人经历" }] : []),
        ]}
        onChange={(v) => change({ ask: v === "ask", message: null })}
      />
      <TextField
        label="联系草稿"
        value={draft}
        placeholder="可以直接写，或先在岗位页选择一项要求。"
        rows={4}
        onChange={(message) => change({ message })}
      />
      {!!unsupported.length && (
        <Text size="sm" role="alert">
          这些数字未在所选资料中找到，请核实后再使用。{unsupported.join("、")}
        </Text>
      )}
      <Assistance
        owner={m.agentOwner}
        input={{
          capability: "greeting",
          source: fact,
          context: [job.role, need, ask ? "仅询问是否为必要条件，不声称有相关经验。" : ""]
            .filter(Boolean)
            .join("\n"),
          ...(fact ? m.anchor : undefined),
        }}
        scope={JSON.stringify([job, value.channel, value.recipient])}
        disabled={!need}
        draft={draft}
        useLabel="替换联系草稿"
        onUse={(candidate) => change({ message: candidate.suggestion })}
      />
      <div className="grid min-w-0 gap-3 py-5">
        <SectionHeading>联系前核对</SectionHeading>
        <PacketReview packet={packet} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {m.document && !m.containsPrivate && (
            <Text muted className="basis-full">
              附件包含整份简历的可见内容和联系方式。请在编辑器中核对后再选用。
            </Text>
          )}
          {attachment ? (
            <>
              <Text as="span" className="wrap-anywhere">
                {attachment.title} · v{m.document?.version}
              </Text>
              <ResumeExportButton snapshot={attachment} />
              <Button
                variant="ghost"
                onClick={() => {
                  change({ attachment: undefined });
                }}
              >
                取消选择附件
              </Button>
            </>
          ) : m.containsPrivate ? (
            <Text size="sm">
              这份材料含有本页标为保密的经历。请在副本中隐藏或移除后再选择附件。
            </Text>
          ) : m.document ? (
            <PendingButton
              variant="outline"
              disabled={m.conflict}
              icon={<Paperclip />}
              busy={loading}
              onClick={attach}
            >
              核对并选用 {m.document.title.slice(0, 18)} · v{m.document.version}
            </PendingButton>
          ) : (
            <Text as="span" muted>
              粘贴的文字不会自动成为附件。
            </Text>
          )}
        </div>
        {missing.length > 0 && (
          <Text muted size="sm">
            还可补充 {missing.join("、")}。仅询问岗位时可不附简历。
          </Text>
        )}
        <div className="flex flex-wrap gap-2">
          <CopyButton text={draft} label="复制消息" disabled={tooLong || m.isPrivate(draft)} />
          <Button
            variant="outline"
            disabled={!canSave}
            onClick={() =>
              list.add({
                packet,
                attachment,
                listingId,
                listingVersion,
                segments: attachment ? m.segments.map(({ text }) => ({ text })) : [],
              })
            }
          >
            加入投递清单
          </Button>
          {email && draft && !tooLong && !m.isPrivate(draft) && (
            <Button asChild variant="outline">
              <a
                href={`mailto:${encodeURIComponent(value.recipient.trim())}?subject=${encodeURIComponent(job.role.replace(/[\r\n]/g, ""))}&body=${encodeURIComponent(draft)}`}
              >
                <Mail />
                <Text as="span">打开邮件草稿</Text>
              </a>
            </Button>
          )}
          {!m.owner && fromBossChannel(value.channel) && <BossLink />}
          <Button variant="ghost" onClick={() => change({ message: null })}>
            恢复草稿
          </Button>
        </div>
        <Text muted size="sm">
          复制、下载或打开邮件后只表示材料已准备。附件需要自行添加，发送由你完成。
        </Text>
      </div>
      {!m.document && !m.containsPrivate && m.pasted && (
        <Disclosure keepMounted title="用粘贴稿创建独立简历">
          <Text>进入编辑器后将离开本页，请先留存需要的材料。</Text>
          <MarkdownQuickCreate key={m.pasted} initialMarkdown={m.pasted} initialTitle={job.role} />
        </Disclosure>
      )}
      {tooLong && (
        <Text role="alert">岗位描述、联系正文和引用经历各限 4,000 字，请选段或修改后再继续。</Text>
      )}
      {m.isPrivate(draft) && (
        <Text role="alert">联系正文可能含保密信息，请先核对原文和公开范围。</Text>
      )}
      {fromBossChannel(value.channel) && (
        <Text muted size="sm">
          发起沟通时对方可能看到平台在线简历。简序文件与平台已上传的附件需分别核对，复制和下载均不代表已投。
        </Text>
      )}
      <SectionHeading>记录这次机会</SectionHeading>
      <ProgressFields value={value.progress} onChange={(progress) => change({ progress })} />
      {!canSave && (
        <Text muted size="sm">
          填写公司、岗位和正文后可记录本次材料。
        </Text>
      )}
      <div className="flex flex-wrap gap-2">
        <PendingButton
          variant="outline"
          busy={store.busy}
          disabled={!canSave}
          onClick={() => void save(false)}
        >
          仅本页记录
        </PendingButton>
        {store.days > 0 && (
          <Button disabled={!canSave || store.busy} onClick={() => setConfirm(true)}>
            保存到我的机会
          </Button>
        )}
      </div>
      {confirm && (
        <ConfirmDialog
          title="留存这次机会？"
          description={`在账号内留存 ${store.days} 天，包含公司、团队、岗位描述、已选岗位编号与来源、渠道、收件方、正文、经历依据、状态和约定。${attachment ? "同时保存已选附件的可见内容，原稿变更或删除不会同步移除留存快照。" : "本次未选择附件。"} 可在跟进页提前删除。`}
          onDismiss={() => setConfirm(false)}
          onConfirm={() => void save(true)}
          busy={store.busy}
          confirmLabel="确认留存"
        />
      )}
    </>
  );
}
