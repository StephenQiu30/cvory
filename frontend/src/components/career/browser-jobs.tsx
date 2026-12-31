"use client";
import { useMemo, useRef, useState } from "react";
import { Disclosure } from "@/components/shared/disclosure";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/typeset";
import { SectionHeading } from "@/components/layout/headings";
import { filterSummary, MATCH_VERSION, type JobFilters } from "@/lib/storage/job-rules";
import {
  readObservations,
  mergeObservations,
  observedRows,
  observations,
  blockedEffect,
  type Observation,
} from "@/lib/storage/browser-jobs";
import { getStoredAuthSession } from "@/lib/auth-session";
import { protectedPacket, type ApplicationList } from "./application-list";
import { Choice } from "./fields";
import {
  type BossClient,
  type Action,
  describeTime,
  attemptStatuses,
  receiptNames,
} from "./use-boss";
import type { Materials } from "./use-materials";
import { states, type Opportunities } from "./opportunities";
import { currentFile } from "./use-materials";

export function useBrowserJobs(
  list: ApplicationList,
  m: Materials,
  store: Opportunities,
  client: BossClient
) {
  const [entries, setEntries] = useState<Observation[]>([]);
  const [pending, setPending] = useState<Observation[]>([]);
  const [selected, setSelected] = useState("none");
  const [clear, setClear] = useState(false);
  const context = useRef("");
  const rows = useMemo(() => observedRows(entries), [entries]);
  const recordsUnavailable = !store.loaded || store.failed || store.busy;
  function blocked(ref: string, action: Action, via: "channel" | "browser" = "channel") {
    return (
      recordsUnavailable ||
      blockedEffect(ref, action, entries, store.rows, client.data?.attempts ?? [], via)
    );
  }
  const available = list.items.filter((item) => {
    const p = item.packet;
    return (
      p.boss_target?.source === "browser" &&
      p.channel === "BOSS 直聘" &&
      p.jd.trim() &&
      item.attachment &&
      !list.editing[item.id] &&
      !protectedPacket(item, m) &&
      m.documents.some((doc) => doc.id === p.resume_id && doc.version === p.expected_version)
    );
  });
  const chosen = available.find((item) => item.id === selected);
  const material = chosen && {
    id: chosen.id,
    ref: chosen.packet.boss_target?.ref,
    company: chosen.packet.company,
    role: chosen.packet.role,
    jd: chosen.packet.jd,
    title: chosen.attachment?.title,
    version: chosen.packet.expected_version,
  };
  const stale = selected !== "none" && !material;
  function connect(element: HTMLDivElement, filters: JobFilters) {
    context.current ||= crypto.randomUUID();
    if (!stale)
      element.dataset.cvoryScreening = JSON.stringify({
        version: MATCH_VERSION,
        context: context.current,
        rules: filters,
        material,
      });
    function onImport(event: Event) {
      if (
        !(event instanceof CustomEvent) ||
        pending.length ||
        event.target !== element ||
        getStoredAuthSession()?.user.id !== m.owner
      )
        return;
      const batch = readObservations(event.detail);
      if (!batch || entries.length + batch.length > 200) return;
      setPending(batch);
      event.preventDefault();
    }
    function onCheck(event: Event) {
      if (
        !(event instanceof CustomEvent) ||
        event.target !== element ||
        typeof event.detail !== "string" ||
        stale ||
        pending.length ||
        client.busy ||
        client.stopping ||
        client.error ||
        (m.owner && !client.data) ||
        getStoredAuthSession()?.user.id !== m.owner
      )
        return;
      try {
        const check = JSON.parse(event.detail) as { ref: string; action: Action };
        if (
          !check ||
          !["open", "request", "send"].includes(check.action) ||
          (chosen && (check.ref !== material?.ref || !currentFile(client.owner, chosen.packet)))
        )
          return;
        if (!blocked(check.ref, check.action, "browser")) event.preventDefault();
      } catch {
        return;
      }
    }
    element.addEventListener("cvory:boss-import", onImport);
    element.addEventListener("cvory:boss-check", onCheck);
    return () => {
      delete element.dataset.cvoryScreening;
      element.removeEventListener("cvory:boss-import", onImport);
      element.removeEventListener("cvory:boss-check", onCheck);
    };
  }
  function discard() {
    setEntries([]);
    setPending([]);
    setSelected("none");
    context.current = "";
    setClear(false);
  }
  return {
    entries,
    rows,
    selected,
    setSelected,
    available,
    stale,
    connect,
    blocked,
    recordsUnavailable,
    history(ref: string) {
      return [
        ...store.rows
          .filter((r) => r.packet.boss_target?.ref === ref)
          .map((row) =>
            [
              "本人记录",
              row.manual_action === "contacted" ? "已沟通" : states[row.status],
              row.acted_at && describeTime(row.acted_at),
            ]
              .filter(Boolean)
              .join(" · ")
          ),
        ...(client.data?.attempts ?? [])
          .filter((a) => a.review.posting.external_id === ref)
          .map((a) =>
            [
              client.data?.session?.simulated ? "模拟渠道" : "渠道",
              attemptStatuses[a.state],
              ...a.events.map((e) => receiptNames[e.kind]),
              a.started_at && describeTime(a.started_at),
            ]
              .filter(Boolean)
              .join(" · ")
          ),
      ];
    },
    pending,
    clear,
    setClear,
    discard,
    dismiss: () => setPending([]),
    accept: () => {
      setEntries(mergeObservations(entries, pending));
      setPending([]);
    },
    title: (id?: string) => {
      const item = available.find((row) => row.id === id);
      return item?.attachment
        ? item.attachment.title + " · v" + item.packet.expected_version
        : "原对照稿件已移出或变化";
    },
  };
}
export type BrowserJobs = ReturnType<typeof useBrowserJobs>;

export function BrowserPanel({
  browser: b,
  filters,
}: {
  browser: BrowserJobs;
  filters: JobFilters;
}) {
  return (
    <Disclosure title="浏览器单岗投递">
      <div ref={(node) => (node ? b.connect(node, filters) : undefined)}>
        <Text size="sm" preserve>
          {filterSummary(filters).join(" · ") ||
            "尚未设置筛选条件。可先从候选中选择，填写并应用条件。"}
        </Text>
      </div>
      <Text muted size="sm">
        在本机 Chrome
        点简序扩展读取条件，保留此页。到职位列表或详情暂存摘要，再回这里点扩展带回核对。仅在平台允许的范围内使用。
      </Text>
      {(!!b.available.length || b.stale) && (
        <>
          <Choice
            label="用于人工对照的简序稿件"
            value={b.selected}
            onChange={b.setSelected}
            options={[
              { value: "none", label: "只核对平台附件" },
              ...b.available.map((item) => ({
                value: item.id,
                label: [
                  item.packet.company,
                  item.packet.role,
                  item.packet.boss_target?.ref,
                  b.title(item.id),
                ].join(" · "),
              })),
            ]}
          />
          {b.stale && <Text role="alert">原稿件正被编辑、已移出或已变化，请重新选择。</Text>}
          <Text size="sm" muted>
            选择后重新读取条件。扩展只读取选定稿件的标题、版本和对应岗位摘要，不会上传简历。请自行核对两个文件的内容。
          </Text>
        </>
      )}
      <Text size="sm" muted>
        扩展暂存 30 分钟，含筛选和屏蔽词。摘要只加入本页，不会发起沟通或投递。只读版不点击招聘页面。
      </Text>
      {!!b.pending.length && (
        <section className="grid min-w-0 gap-3">
          <SectionHeading>待核对的网页摘要 · {b.pending.length} 条</SectionHeading>
          <div className="grid min-w-0 divide-y">
            {b.pending.map((r, i) => (
              <div className="grid min-w-0 gap-1 py-2" key={i}>
                <Text medium preserve>
                  {[r.company, r.role, r.ref].join(" · ")}
                </Text>
                <Text size="sm" muted preserve>
                  {[
                    observations[r.event],
                    r.city,
                    r.salary,
                    r.experience,
                    r.education,
                    r.industry,
                    r.size,
                    r.funding,
                    r.activity,
                    r.contact_status,
                    new Date(r.at).toLocaleString(),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {r.jd && (
                  <Text size="sm" preserve>
                    {r.jd}
                  </Text>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={b.accept}>确认加入本页</Button>
            <Button variant="outline" onClick={b.dismiss}>
              放弃这批摘要
            </Button>
          </div>
        </section>
      )}
      {!!b.entries.length && (
        <Button className="justify-self-start" variant="outline" onClick={() => b.setClear(true)}>
          清除网页观察
        </Button>
      )}
    </Disclosure>
  );
}

export function BrowserHistory({ browser: b }: { browser: BrowserJobs }) {
  if (!b.entries.length) return null;
  return (
    <section className="grid min-w-0 gap-3">
      <SectionHeading>网页观察 · {new Set(b.entries.map((e) => e.ref)).size} 岗</SectionHeading>
      <Text size="sm" muted>
        仅限本页。网页提示不能证明送达，不计入渠道回执。已操作的岗位请先核实原会话。
      </Text>
      <div className="grid divide-y">
        {[...new Set(b.entries.map((entry) => entry.ref))].map((ref) => {
          const events = b.entries.filter((e) => e.ref === ref);
          const labels = [...new Set(events.map((e) => [e.company, e.role].join(" · ")))];
          return (
            <div className="grid min-w-0 gap-1 py-3" key={ref}>
              <Text medium preserve>
                {labels.join(" / ")} · {ref}
              </Text>
              {events.map((e, i) => (
                <Text key={i} size="sm" preserve>
                  {[
                    observations[e.event],
                    e.material && b.title(e.material),
                    describeTime(new Date(e.at).toISOString()),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              ))}
              {b.history(ref).map((row, i) => (
                <Text key={i} muted size="sm" preserve>
                  {row}
                </Text>
              ))}
            </div>
          );
        })}
      </div>
      <Button className="justify-self-start" variant="outline" onClick={() => b.setClear(true)}>
        清除网页观察
      </Button>
    </section>
  );
}
export function ClearBrowserJobs({ browser: b }: { browser: BrowserJobs }) {
  return b.clear ? (
    <ConfirmDialog
      destructive
      title="清除本页的网页观察？"
      description="移除网页候选和本页观察记录，取消稿件对照。已带入的岗位、清单、本人补记与渠道记录保留。扩展内的暂存需另行清除。"
      confirmLabel="确认清除网页观察"
      onConfirm={b.discard}
      onDismiss={() => b.setClear(false)}
    />
  ) : null;
}
