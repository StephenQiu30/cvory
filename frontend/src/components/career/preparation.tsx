"use client";
import { Text } from "@/components/ui/typeset";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Files, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { SectionHeading } from "@/components/layout/headings";
import { PendingButton } from "@/components/shared/pending-button";
import { ConfirmDialog, FormDialog } from "@/components/shared/dialogs";
import { datesToCheck, prepareContact } from "@/lib/storage/career";
import { RoleWriting } from "./role-writing";
import { Assistance } from "./assistance";
import { TextField, Choice, CopyButton } from "./fields";
import type { Materials } from "./use-materials";

export const emptyJob = { company: "", team: "", role: "", jd: "" };
export type Job = typeof emptyJob;
export type Assessment = { status: string; target: string; quote: string; document?: string };
export const evidenceKinds = [
  { value: "unknown", label: "待核实" },
  { value: "direct", label: "直接依据" },
  { value: "related", label: "相邻经验" },
  { value: "conflict", label: "条件冲突" },
];
export function requirements(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function Sources({ m }: { m: Materials }) {
  const [review, setReview] = useState(false);
  const dates = datesToCheck(m.fact, m.comparison);
  const context = [
    m.action.trim() && "本人行动（补充）" + m.action,
    m.teamResult.trim() && "团队结果（不可归为个人业绩）" + m.teamResult,
    m.comparison.trim() && "待核实材料 " + m.comparison,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <div className="grid min-w-0 gap-4">
      <SectionHeading>本人经历</SectionHeading>
      {m.owner && (
        <div className="flex min-w-0 items-end gap-2">
          <Choice
            label="经历来源"
            value={m.document?.resume_id ?? "manual"}
            options={[
              { value: "manual", label: "手动粘贴" },
              ...m.documents.map((doc) => ({
                value: doc.id,
                label: doc.title + " · v" + doc.version,
              })),
            ]}
            onChange={(id) => void m.open(id === "manual" ? "" : id)}
            disabled={m.busy}
          />
          <Button
            className="mobile-control"
            variant="outline"
            disabled={m.busy}
            onClick={() => void m.list()}
          >
            刷新列表
          </Button>
        </div>
      )}
      {m.failed && (
        <Text size="sm" role="alert">
          暂时无法读取账号稿件，请刷新列表或手动粘贴。
        </Text>
      )}
      {m.document ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="secondary">
            {m.document.is_copy ? "岗位副本" : "原稿"} · v{m.document.version}
          </Badge>
          <Text as="span" className="min-w-0 wrap-anywhere">
            {m.document.title}
          </Text>
          <Button asChild variant="link" size="sm">
            <Link href={"/resume/" + m.document.resume_id} target="_blank" rel="noopener">
              打开编辑器
            </Link>
          </Button>
        </div>
      ) : (
        <TextField
          label="粘贴原文，每行一条"
          value={m.pasted}
          onChange={m.changePasted}
          placeholder="例如，每周汇总门店报表，核对异常记录。"
          rows={5}
        />
      )}
      <Choice
        label="本次选段"
        value={m.target || "none"}
        disabled={m.busy}
        options={[
          { value: "none", label: "不引用经历" },
          ...m.segments.map((item) => ({
            value: item.target,
            label: item.label + " · " + item.text.slice(0, 72),
          })),
        ]}
        onChange={(id) => m.choose(id === "none" ? "" : id)}
      />
      {m.needsReview && (
        <div className="grid justify-items-start gap-2">
          <Text size="sm" role="status">
            保密片段已变化。核对整份材料前，暂停引用和选用附件。
          </Text>
          <Button variant="outline" onClick={() => setReview(true)}>
            重新核对本稿的公开范围
          </Button>
          {review && (
            <ConfirmDialog
              title="已逐项核对这份材料？"
              description="请先确认所有保密信息均已隐藏、移除或获准公开。确认后清除本稿的保密标记，仍需按条确认本人贡献。其他稿件的保密标记不变。"
              confirmLabel="已核对本稿"
              onDismiss={() => setReview(false)}
              onConfirm={() => {
                m.reviewMaterial();
                setReview(false);
              }}
            />
          )}
        </div>
      )}
      {m.document && !m.segments.length && (
        <Text muted size="sm">
          暂无可选正文。可先在编辑器填写经历，或改用手动粘贴。
        </Text>
      )}
      {m.fact && (
        <>
          <Text size="sm" preserve>
            {m.fact}
          </Text>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <TextField
              label="我具体做了什么"
              value={m.action}
              max={600}
              placeholder="例如，核对异常订单"
              onChange={(text) => {
                m.setAction(text);
                m.invalidateApproval();
              }}
            />
            <TextField
              label="团队结果（可留空）"
              value={m.teamResult}
              max={600}
              placeholder="不确定的数字先留空"
              onChange={(text) => {
                m.setTeamResult(text);
                m.invalidateApproval();
              }}
            />
          </div>
          <TextField
            label="另一份资料或待核实的细节"
            value={m.comparison}
            onChange={(value) => {
              m.setComparison(value);
              m.invalidateApproval();
            }}
            placeholder="例如，旧稿写的是三月，周报从四月才开始。"
            rows={3}
          />
          {dates.length > 0 && (
            <Text size="sm" className="wrap-anywhere" role="status">
              请核对时间 {dates.join("、")}
              。可以保留待核实状态，确认公开时只采用原句。需要改日期时请先修正原文。
            </Text>
          )}
          <Choice
            label="这条经历的使用范围"
            disabled={m.needsReview}
            value={m.visibility}
            options={[
              { value: "unknown", label: "待核实，暂不写入材料" },
              { value: "private", label: "保密，不用于辅助和对外文案" },
              { value: "public", label: "已确认本人贡献，原句可公开" },
            ]}
            onChange={m.setVisibility}
          />
          {m.visibility !== "private" && !m.isPrivate(context) && (
            <Assistance
              owner={m.agentOwner}
              input={{ capability: "evidence", source: m.fact, context, ...m.anchor }}
            />
          )}
        </>
      )}
    </div>
  );
}

function Revision({ m, job, need }: { m: Materials; job: Job; need: string }) {
  const [name, setName] = useState<string>();
  const doc = m.document;
  const editable = !doc || doc.is_copy;
  const latest = m.latest?.segments.find((row) => row.target === m.target);
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeading>逐句改写</SectionHeading>
        {doc && (
          <PendingButton
            variant="outline"
            className="mobile-control"
            icon={<Files />}
            busy={m.busy}
            disabled={m.conflict}
            onClick={() =>
              setName(
                [job.company, job.team, job.role].filter(Boolean).join(" · ").slice(0, 120) ||
                  doc.title.slice(0, 114) + "（岗位稿）"
              )
            }
          >
            创建岗位副本
          </PendingButton>
        )}
      </div>
      {name !== undefined && (
        <FormDialog
          title="创建独立岗位副本"
          description={`从「${doc?.title}」v${doc?.version} 复制完整私稿，副本默认关闭分享。`}
          submitLabel="创建副本"
          disabled={!name.trim()}
          busy={m.busy}
          onDismiss={() => setName(undefined)}
          onSubmit={async () => {
            await m.copy(name);
            setName(undefined);
          }}
        >
          <TextField label="副本名称" value={name} onChange={setName} max={120} />
        </FormDialog>
      )}
      {m.fact && m.allowed ? (
        <>
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            <div className="grid min-w-0 content-start gap-2 text-sm">
              <Text as="strong">{doc ? `${doc.title} · v${doc.version}` : "当前原句"}</Text>
              <Text preserve>{m.fact}</Text>
            </div>
            <TextField
              label="拟替换为"
              value={m.edit}
              onChange={m.setEdit}
              disabled={m.busy}
              rows={3}
            />
          </div>
          {!!m.extra.length && (
            <Text size="sm" role="alert">
              原文没有 {m.extra.join("、")}，请先核实并更新依据。
            </Text>
          )}
          {!editable && (
            <Text muted size="sm">
              原稿只读。可先比较建议，创建岗位副本后再采纳。
            </Text>
          )}
          <Assistance
            owner={m.agentOwner}
            input={{ capability: "rewrite", source: m.fact, context: "", ...m.anchor }}
            scope={JSON.stringify(job)}
            draft={m.edit}
            useLabel="放入改写栏"
            onUse={(candidate) => m.stageSuggestion("rewrite", candidate.suggestion)}
            onRevoke={() => m.clearSuggestion("rewrite")}
            disabled={m.busy || m.conflict}
          />
          {m.agentOwner && (
            <RoleWriting
              key={JSON.stringify([
                job,
                need,
                doc?.resume_id,
                doc?.version,
                m.target,
                m.fact,
                m.publicationRevision,
              ])}
              owner={m.agentOwner}
              input={{ capability: "tailor", source: m.fact, context: "", ...m.anchor }}
              requirement={need}
              draft={m.edit}
              isPrivate={m.isPrivate}
              useLabel="放入岗位改写栏"
              onApply={(item, supplement) =>
                m.stageSuggestion("tailor", item.suggestion, supplement)
              }
              onInvalidate={() => m.clearSuggestion("tailor")}
              disabled={m.busy || m.conflict}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <PendingButton
              className="mobile-control"
              busy={m.busy}
              disabled={!m.readyToEdit}
              onClick={() => void m.save()}
            >
              {doc ? "仅采纳到岗位副本" : "替换本页这一行"}
            </PendingButton>
            <Button
              className="mobile-control"
              variant="outline"
              disabled={m.busy}
              onClick={() => m.setEdit(m.fact)}
            >
              保留原句
            </Button>
            {m.undo && (
              <Button
                className="mobile-control"
                variant="outline"
                disabled={m.busy || m.conflict}
                onClick={() => void m.save(true)}
              >
                <Undo2 />
                撤销采纳
              </Button>
            )}
          </div>
        </>
      ) : (
        <Text muted size="sm">
          选中一条经历并确认可公开后，就能逐句比较。没有合适的经历可以先询问岗位要求。
        </Text>
      )}
      {m.conflict && doc && (
        <div role="alert" className="grid justify-items-start gap-2 text-sm">
          <Text>稿件有新版本或本机修改，已停止保存。请先在编辑器处理未同步的修改。</Text>
          {m.latest && (
            <div className="grid gap-1">
              <Text as="strong">云端版本 · v{m.latest.version}</Text>
              {latest ? (
                <Text preserve>{latest.text}</Text>
              ) : (
                <Text>原位置已变化，请先复制修改，再重新选择经历。</Text>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <CopyButton text={m.edit} label="复制改写" />
            <Button variant="outline" disabled={m.busy} onClick={m.reload}>
              重载并重新比较
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Preparation({
  m,
  job,
  setJob,
  selected,
  setSelected,
  assessments,
  assess,
  next,
  skip,
}: {
  m: Materials;
  job: Job;
  setJob: (job: Job) => void;
  selected: number;
  setSelected: (n: number) => void;
  assessments: Record<number, Assessment>;
  assess: (value: Assessment) => void;
  next: () => void;
  skip: () => void;
}) {
  const needs = requirements(job.jd);
  const need = needs[selected] ?? "";
  const ask = prepareContact(job.role, need, "", true);
  const fact = m.allowed ? m.fact : "";
  return (
    <>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2 lg:gap-10">
        <div className="grid min-w-0 gap-4">
          <SectionHeading>目标岗位</SectionHeading>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <TextField
              label="公司"
              value={job.company}
              onChange={(company) => setJob({ ...job, company })}
              max={120}
            />
            <TextField
              label="团队"
              value={job.team}
              onChange={(team) => setJob({ ...job, team })}
              max={120}
            />
          </div>
          <TextField
            label="岗位名称"
            value={job.role}
            onChange={(role) => setJob({ ...job, role })}
            max={120}
          />
          <TextField
            label="岗位描述，每行一项要求"
            placeholder="例如，熟悉周报流程，能独立搭建看板。"
            rows={5}
            value={job.jd}
            onChange={(jd) => setJob({ ...job, jd })}
          />
          {!!needs.length && (
            <>
              <Choice
                label="本次对照"
                value={String(selected)}
                options={needs.map((label, i) => ({
                  value: String(i),
                  label: `${i + 1}. ${label.slice(0, 100)}`,
                }))}
                onChange={(value) => setSelected(Number(value))}
              />
              <Choice
                label="与本人经历的关系"
                value={assessments[selected]?.status ?? "unknown"}
                options={evidenceKinds.filter(
                  (item) => !!fact || !["related", "direct"].includes(item.value)
                )}
                onChange={(status) =>
                  assess({ status, target: m.target, quote: fact, document: m.document?.resume_id })
                }
              />
              <Text size="sm" muted className="wrap-anywhere whitespace-pre-wrap">
                岗位要求　{need}
                {"\n"}本人原句　{fact || "暂无可引用的依据"}
              </Text>
              {/(负责|主导|牵头|独立)/.test(need) &&
                /(协助|参与|配合|支持)/.test(fact) &&
                !/(负责|主导|牵头|独立)/.test(fact) && (
                  <Text size="sm" role="status">
                    这段经历可能属于相邻经验。你独立决定或完成了哪一步？只有参与依据时，建议先问清负责范围。
                  </Text>
                )}
              <Assistance
                owner={m.agentOwner}
                input={{
                  capability: "match",
                  source: fact,
                  context: need,
                  ...(fact ? m.anchor : undefined),
                }}
                scope={JSON.stringify([job, selected, m.publicationRevision])}
                draft={assessments[selected]?.status}
                useLabel={(candidate) => (candidate.assessment ? "确认使用这项判断" : undefined)}
                onUse={({ assessment }) => {
                  if (assessment && (fact || assessment === "unknown")) {
                    assess({
                      status: assessment,
                      target: m.target,
                      quote: fact,
                      document: m.document?.resume_id,
                    });
                  }
                }}
              />
            </>
          )}
        </div>
        <Sources m={m} />
      </div>
      {!!needs.length && (
        <div className="grid min-w-0 gap-3">
          <SectionHeading>逐项核对</SectionHeading>
          <ol className="divide-y text-sm">
            {needs.map((row, i) => {
              const value = assessments[i];
              return (
                <li
                  key={i}
                  className="grid min-w-0 items-start gap-2 py-3 sm:grid-cols-[1fr_auto_1fr]"
                >
                  <Text className="wrap-anywhere">{row}</Text>
                  <Badge variant="secondary">
                    {evidenceKinds.find((k) => k.value === value?.status)?.label ?? "待核实"}
                  </Badge>
                  <Text muted className="wrap-anywhere">
                    {value?.quote || "暂无本人依据"}
                  </Text>
                </li>
              );
            })}
          </ol>
          {ask && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Text size="sm" className="min-w-0 flex-1 basis-64 wrap-anywhere">
                {ask}
              </Text>
              <CopyButton text={ask} label="复制询问" />
            </div>
          )}
        </div>
      )}
      <Separator />
      <Revision m={m} job={job} need={need} />
      <div className="flex flex-wrap gap-2">
        <Button className="mobile-control" onClick={next}>
          准备联系
          <ArrowRight />
        </Button>
        <Button variant="ghost" onClick={skip}>
          暂缓这个岗位
        </Button>
      </div>
    </>
  );
}
