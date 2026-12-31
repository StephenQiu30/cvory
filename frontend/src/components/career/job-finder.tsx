"use client";

import { useMemo, useRef, useState } from "react";
import { ClipboardPaste, ListFilter, SlidersHorizontal } from "lucide-react";
import { Disclosure } from "@/components/shared/disclosure";
import { ConfirmDialog, DialogPanel } from "@/components/shared/dialogs";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Text } from "@/components/ui/typeset";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  type Group,
  emptyFilters,
  MATCH_VERSION,
  publicQuery,
  threshold,
  type JobFilters,
} from "@/lib/storage/job-rules";
import {
  editableRows,
  groupRows,
  ranked,
  type JobRow,
  type Candidate,
} from "@/lib/storage/job-import";
import { CopyButton, TextField } from "./fields";
import { JobPaste } from "./job-paste";
import type { Job } from "./preparation";

const labels = { all: "全部", priority: "优先看", check: "待核实", excluded: "排除" };
type FilterKey = keyof JobFilters;
const fields: Array<[FilterKey, string, string]> = [
  ["roles", "职位关键词", "后端、服务端"],
  ["skills", "职责技能词", "Java、Go、Golang"],
  ["cities", "工作地", "杭州、上海"],
  ["prefer", "优先考虑", "Kafka"],
  ["exclude", "排除词", "外包、驻场"],
  ["minimum", "最低月薪（K）", "25"],
  ["blocked", "屏蔽企业", "仅匹配公司名称"],
];

export function FilterFields({
  value,
  onChange,
}: {
  value: JobFilters;
  onChange: (f: JobFilters) => void;
}) {
  const search = publicQuery(value);
  return (
    <div className="grid min-w-0 gap-4">
      <Text muted size="sm">
        同一栏任一词命中即可，各栏同时满足。多个词或别名用顿号分开，留空不限。偏好只影响顺序。
      </Text>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {fields.map(([key, label, placeholder]) => (
          <TextField
            key={key}
            label={label}
            value={value[key]}
            max={key === "minimum" ? 16 : 300}
            placeholder={placeholder}
            onChange={(text) => onChange({ ...value, [key]: text })}
          />
        ))}
      </div>
      {threshold(value.minimum) === undefined && (
        <Text role="alert">最低月薪请填正数，例如 25 表示每月 25,000 元。</Text>
      )}
      <Text muted size="sm">
        按标注月薪下限比较。底线和屏蔽企业仅用于筛选，不会写入搜索词、助手或投递材料。
      </Text>
      <div className="flex flex-wrap items-center gap-2">
        <Text size="sm" className="min-w-0 flex-1 basis-40 wrap-anywhere">
          {search || "填写职位、职责或工作地可生成搜索词"}
        </Text>
        <CopyButton text={search} label="复制搜索词" />
      </div>
    </div>
  );
}

function Preview({
  entries,
  group,
  onFilter,
  choose,
  changes,
  disabled,
}: {
  entries: ReturnType<typeof ranked>;
  group: keyof typeof labels;
  onFilter: (g: keyof typeof labels) => void;
  choose: (c: Candidate, el: HTMLButtonElement) => void;
  changes: Map<string, Group>;
  disabled: boolean;
}) {
  const [count, setCount] = useState(20);
  const shown = entries.filter((row) => group === "all" || row.group === group);
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap gap-1" aria-label="按筛选结果查看" role="group">
        {(Object.keys(labels) as Array<keyof typeof labels>).map((key) => (
          <Button
            key={key}
            size="sm"
            aria-pressed={key === group}
            variant={key === group ? "secondary" : "ghost"}
            onClick={() => {
              setCount(20);
              onFilter(key);
            }}
          >
            {labels[key]}{" "}
            {key === "all" ? entries.length : entries.filter((r) => r.group === key).length}
          </Button>
        ))}
      </div>
      {shown.length === 0 && (
        <Text muted role="status">
          这个分组暂无岗位。可查看其他分组的判断依据或调整条件。
        </Text>
      )}
      <div className="grid min-w-0 divide-y">
        {shown.slice(0, count).map(({ item, group, reasons, version }) => {
          const prev = changes.get(item.key);
          return (
            <article key={item.key} className="grid min-w-0 gap-2 py-3">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="grid min-w-0 flex-1 basis-52 gap-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <Badge variant={group === "priority" ? "secondary" : "outline"}>
                      {prev ? labels[prev] + " → " : ""}
                      {labels[group]}
                    </Badge>
                    <Text medium className="min-w-0 wrap-anywhere">
                      {item.role || "职位待补充"}
                    </Text>
                  </div>
                  <Text muted size="sm" className="wrap-anywhere">
                    {[
                      item.company || "公司待补充",
                      item.team,
                      item.city || "工作地未知",
                      item.salary || "月薪未知",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </div>
                <Button
                  variant="outline"
                  disabled={disabled}
                  data-candidate={item.key}
                  onClick={(event) => choose(item, event.currentTarget)}
                >
                  比较经历
                </Button>
              </div>
              <Disclosure
                title={reasons[0] + (reasons.length > 1 ? ` · 另 ${reasons.length - 1} 项` : "")}
              >
                <Text preserve>{reasons.join(" · ")}</Text>
                <Text size="sm" muted>
                  筛选规则 v{version} · {item.sources.length} 条来源
                </Text>
                {item.sources.map((source) => (
                  <div key={source.line} className="grid min-w-0 gap-1">
                    <Text size="sm" muted preserve>
                      {[
                        source.source,
                        "第 " + source.line + " 行",
                        source.ref,
                        source.observed,
                        source.company,
                        source.team,
                        source.role,
                        source.city,
                        source.salary,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                    <Text preserve>{source.jd || "未提供职责摘要"}</Text>
                  </div>
                ))}
              </Disclosure>
            </article>
          );
        })}
      </div>
      {count < shown.length && (
        <Button variant="outline" onClick={() => setCount(count + 20)}>
          显示更多岗位
        </Button>
      )}
    </div>
  );
}

export function JobFinder({
  active,
  direction,
  busy,
  dirty,
  onChoose,
  filters,
  onFilters,
}: {
  active: boolean;
  direction: boolean;
  busy: boolean;
  dirty: boolean;
  onChoose: (job: Job) => void;
  filters: JobFilters;
  onFilters: (filters: JobFilters) => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(true);
  const [draft, setDraft] = useState(filters);
  const [importing, setImporting] = useState(false);
  const [rows, setRows] = useState<JobRow[]>([]);
  const [group, setGroup] = useState<keyof typeof labels>("all");
  const [chosen, setChosen] = useState<Candidate>();
  const [excerpt, setExcerpt] = useState("");
  const [confirm, setConfirm] = useState(false);
  const last = useRef<{ id: string; scroll: number }>(undefined);
  const titleRef = useRef<HTMLHeadingElement>(null);
  function showBeginning() {
    requestAnimationFrame(() => {
      const title = titleRef.current;
      title?.closest('[role="dialog"]')?.scrollTo({ top: 0 });
      title?.focus({ preventScroll: true });
    });
  }
  const items = useMemo(() => groupRows(rows), [rows]);
  const before = useMemo(() => ranked(items, filters), [items, filters]);
  const entries = useMemo(
    () => (editing && draft !== filters ? ranked(items, draft) : before),
    [editing, draft, items, filters, before]
  );
  const prior = new Map(before.map((entry) => [entry.item.key, entry.group]));
  const changes = new Map(
    entries.flatMap(({ item, group }) => {
      const prev = prior.get(item.key);
      return prev && prev !== group ? [[item.key, prev] as const] : [];
    })
  );
  const invalid = threshold(draft.minimum) === undefined;
  const changed = editing && JSON.stringify(filters) !== JSON.stringify(draft);
  function close() {
    setOpen(false);
    setImporting(false);
    setChosen(undefined);
    setConfirm(false);
    setDraft(filters);
    setEditing(!rows.length);
  }
  function finish(item: Candidate, jd: string) {
    onChoose({ role: item.role, company: item.company, team: item.team, jd });
    close();
  }
  function request(item: Candidate, jd: string) {
    setChosen(item);
    setExcerpt(jd);
    if (dirty || item.concerns.length) {
      setConfirm(true);
      return;
    }
    finish(item, jd);
  }
  function choose(item: Candidate, button: HTMLButtonElement) {
    last.current = { id: item.key, scroll: button.closest('[role="dialog"]')?.scrollTop ?? 0 };
    if (item.jd.length > 4000) {
      setChosen(item);
      setExcerpt("");
      return;
    }
    request(item, item.jd);
  }
  function paste(data: JobRow[]) {
    showBeginning();
    setRows(data);
    setImporting(false);
    setGroup("all");
    last.current = undefined;
    if (!changed) setEditing(false);
  }
  return (
    <Dialog
      open={open && active}
      onOpenChange={(next) => {
        if (!next) return close();
        setDraft(filters);
        setOpen(true);
      }}
    >
      {active && (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <Text size="sm" muted>
            {rows.length
              ? `BOSS 直聘 · 自备 ${items.length} 岗 · 优先看 ${before.filter((e) => e.group === "priority").length} 岗`
              : "BOSS 直聘 · 可粘贴多条岗位，按条件比较"}
          </Text>
          <DialogTrigger asChild>
            <Button variant="outline" disabled={busy}>
              <ListFilter />
              {direction ? "筛选岗位" : "从候选中选择"}
            </Button>
          </DialogTrigger>
        </div>
      )}
      {active && !open && (
        <Disclosure title="浏览器单岗投递">
          <div data-cvory-screening={JSON.stringify({ version: MATCH_VERSION, rules: filters })}>
            <Text size="sm" preserve>
              {fields
                .filter(([key]) => filters[key])
                .map(([key, label]) => label + " · " + filters[key])
                .join("\n") || "尚未设置筛选条件。可先从候选中选择，填写并应用条件。"}
            </Text>
          </div>
          <Text size="sm" muted>
            用 Chrome 打开本机简序，点击「简序 · 单岗投递」扩展读取上方条件，包括屏蔽企业。 在 BOSS
            直聘打开一个职位，再点击扩展核对。开聊和发送附件分别确认。
          </Text>
          <Text size="sm" muted>
            条件只在本次浏览器会话中保留。修改条件后请重新读取。仅在平台允许的范围内使用。
          </Text>
        </Disclosure>
      )}
      <DialogPanel
        size="wide"
        className="gap-5"
        onOpenAutoFocus={(event) => {
          if (!last.current) return;
          const panel = event.target as HTMLElement;
          const match = panel.querySelector<HTMLElement>(
            'button[data-candidate="' + last.current.id + '"]'
          );
          if (match) {
            event.preventDefault();
            match.focus({ preventScroll: true });
            panel.scrollTop = last.current.scroll;
          }
        }}
      >
        <DialogHeader>
          <DialogTitle ref={titleRef} tabIndex={-1}>
            {importing
              ? "粘贴岗位"
              : chosen && chosen.jd.length > 4000
                ? "选取岗位描述"
                : "BOSS 直聘 · 筛选岗位"}
          </DialogTitle>
          <DialogDescription>
            自备表格只在本页处理。离开或刷新后清空，不会访问招聘平台。
          </DialogDescription>
        </DialogHeader>
        {importing ? (
          <JobPaste
            initial={{ text: rows.length ? editableRows(rows) : "" }}
            onApply={paste}
            onCancel={() => setImporting(false)}
          />
        ) : chosen && chosen.jd.length > 4000 ? (
          <div className="grid min-w-0 gap-3">
            <Text>原文 {chosen.jd.length} 字，请从中复制连续选段，最多 4,000 字。</Text>
            <Text preserve className="max-h-56 overflow-y-auto">
              {chosen.jd}
            </Text>
            <TextField
              label="带入的原文选段"
              rows={4}
              max={null}
              value={excerpt}
              onChange={setExcerpt}
            />
            <Text muted size="sm">
              {excerpt.length} / 4000 {!chosen.jd.includes(excerpt) && "· 请使用原文"}
            </Text>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setChosen(undefined)}>
                返回列表
              </Button>
              <Button
                disabled={!excerpt.trim() || excerpt.length > 4000 || !chosen.jd.includes(excerpt)}
                onClick={() => request(chosen, excerpt)}
              >
                使用选段
              </Button>
            </div>
          </div>
        ) : (
          <>
            {editing && (
              <div className="grid min-w-0 gap-3">
                <FilterFields value={draft} onChange={setDraft} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    disabled={invalid}
                    onClick={() => {
                      onFilters(draft);
                      showBeginning();
                      setEditing(false);
                    }}
                  >
                    应用条件
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDraft(filters);
                      setEditing(false);
                    }}
                  >
                    取消修改
                  </Button>
                  <Button variant="ghost" onClick={() => setDraft(emptyFilters)}>
                    重置为不限
                  </Button>
                </div>
                {changed && !!items.length && (
                  <Text size="sm" role="status">
                    试算中 · {changes.size} 个岗位移组，应用条件后可带入单岗。
                  </Text>
                )}
              </div>
            )}
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {!editing && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setDraft(filters);
                    setEditing(true);
                  }}
                >
                  <SlidersHorizontal />
                  调整条件
                </Button>
              )}
              <Button
                variant={items.length ? "outline" : "default"}
                onClick={() => {
                  setImporting(true);
                  showBeginning();
                }}
              >
                <ClipboardPaste />
                {items.length ? "修改岗位表格" : "粘贴岗位"}
              </Button>
              {!items.length && (
                <Text muted size="sm">
                  还没有岗位。粘贴表格后即可试算。
                </Text>
              )}
            </div>
            {!!items.length && (
              <Preview
                entries={entries}
                group={group}
                onFilter={setGroup}
                changes={changes}
                disabled={busy || changed}
                choose={choose}
              />
            )}
          </>
        )}
        {confirm && chosen && (
          <ConfirmDialog
            title="带入这个岗位？"
            description={[
              chosen.company,
              chosen.team,
              chosen.role,
              ...chosen.concerns,
              dirty
                ? "当前岗位、选段补充、未保存的改写、对照结果和未加入清单的联系草稿会被替换。已保存的简历、清单及记录不变。"
                : "已核对来源，仅带入当前这一行。",
            ]
              .filter(Boolean)
              .join(" · ")}
            onDismiss={() => {
              setConfirm(false);
              if (chosen.jd.length <= 4000) setChosen(undefined);
            }}
            onConfirm={() => finish(chosen, excerpt)}
            confirmLabel="确认带入"
            onCloseAutoFocus={(event) => {
              const current = last.current;
              const back =
                current &&
                titleRef.current
                  ?.closest('[role="dialog"]')
                  ?.querySelector<HTMLElement>('button[data-candidate="' + current.id + '"]');
              if (back) {
                event.preventDefault();
                back.focus({ preventScroll: true });
              }
            }}
          />
        )}
      </DialogPanel>
    </Dialog>
  );
}
