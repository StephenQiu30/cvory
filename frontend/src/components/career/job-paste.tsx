"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/typeset";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Disclosure } from "@/components/shared/disclosure";
import {
  columns,
  template,
  groupRows,
  previewRows,
  readSheet,
  type JobRow,
  type Mapping,
} from "@/lib/storage/job-import";
import { Choice, CopyButton, TextField } from "./fields";

export type Sheet = { text: string; mapping?: Mapping; header?: boolean; skipped?: number[] };
const options = [
  ...Object.entries(columns).map(([value, label]) => ({ value, label })),
  { value: "ignore", label: "忽略此列" },
];

export function JobPaste({
  initial,
  onCancel,
  onApply,
}: {
  initial: Sheet;
  onCancel: () => void;
  onApply: (rows: JobRow[]) => void;
}) {
  const [value, setValue] = useState(initial);
  const oversized = value.text.length > 250000;
  const sheet = useMemo(() => readSheet(oversized ? "" : value.text), [value.text, oversized]);
  const { mapping = sheet.mapping, header = sheet.header } = value;
  const skipped = new Set(value.skipped);
  const { rows, errors, ready, issue } = previewRows(sheet, mapping, header, skipped);
  const items = groupRows(rows);
  const warnings = items.filter((item) => item.concerns.length || item.sources.length > 1);
  const [limit, setLimit] = useState(12);
  function skip(line: number) {
    if (skipped.has(line)) skipped.delete(line);
    else skipped.add(line);
    setValue({ ...value, skipped: [...skipped] });
  }
  const byLine = new Map(errors.map((e) => [e.line, e.error]));
  const lines = sheet.lines
    .slice(header ? 1 : 0)
    .sort((a, b) => Number(byLine.has(b.line)) - Number(byLine.has(a.line)));
  return (
    <div className="grid min-w-0 gap-4">
      <Text muted size="sm">
        从表格复制带标题的岗位资料，支持制表符和
        CSV。粘贴有权使用的摘要即可，请去掉链接和登录信息。确认后会替换本页候选，已准备的材料保留。
      </Text>
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton label="复制表头" text={template} />
        <Text size="sm" muted>
          {Object.values(columns).join(" · ")}
        </Text>
      </div>
      <TextField
        rows={6}
        label="岗位表格"
        max={null}
        placeholder={"公司\t职位\t工作地\t月薪\t职责摘要"}
        value={value.text}
        onChange={(text) => {
          setValue({ text });
          setLimit(12);
        }}
      />
      {oversized && <Text role="alert">单次最多 25 万字，请拆分后再粘贴。原文尚未导入。</Text>}
      {!!sheet.lines.length && !oversized && (
        <>
          <Label>
            <Switch
              checked={header}
              onCheckedChange={(checked) => setValue({ ...value, header: checked, skipped: [] })}
            />
            首行是表头
          </Label>
          <Disclosure
            title={`核对列名 · ${mapping.map((key) => (key === "ignore" ? "忽略" : columns[key])).join(" / ")}`}
          >
            <div className="grid min-w-0 gap-3 sm:grid-cols-3">
              {mapping.map((key, i) => (
                <Choice
                  key={i}
                  label={`第 ${i + 1} 列${header ? " · " + sheet.headings[i].slice(0, 20) : ""}`}
                  options={options}
                  value={key}
                  onChange={(field) =>
                    setValue({
                      ...value,
                      mapping: mapping.map((k, j) => (j === i ? (field as Mapping[number]) : k)),
                      skipped: [],
                    })
                  }
                />
              ))}
            </div>
          </Disclosure>
          {issue && <Text role="alert">{issue}</Text>}
          <Text medium role="status">
            {lines.length} 行 · {items.length} 个岗位 · {errors.length} 行有误 · 跳过 {skipped.size}{" "}
            行
          </Text>
          {errors.length > 0 && (
            <Text size="sm" role="alert">
              请修正表格或逐行跳过。
              {errors
                .slice(0, 5)
                .map((e) => `第 ${e.line} 行 ${e.error}`)
                .join("，")}
            </Text>
          )}
          {warnings.length > 0 && (
            <Text size="sm" preserve>
              {warnings
                .slice(0, 10)
                .map(
                  (item) =>
                    `第 ${item.sources.map((s) => s.line).join("、")} 行 · ${item.concerns.join("，") || "编号相同，确认后合并"}`
                )
                .join("\n")}
            </Text>
          )}
          <div className="grid max-h-72 min-w-0 divide-y overflow-y-auto">
            {lines.slice(0, limit).map(({ cells, line }) => {
              const missing = mapping.flatMap((key, i) =>
                key !== "ignore" && !cells[i] ? [columns[key]] : []
              );
              const error = byLine.get(line);
              return (
                <div key={line} className="flex min-w-0 items-center gap-3 py-2">
                  <Text
                    size="sm"
                    muted={skipped.has(line)}
                    className="min-w-0 flex-1 wrap-anywhere"
                  >
                    第 {line} 行 ·{" "}
                    {error ||
                      cells
                        .filter((_, i) => mapping[i] !== "ignore")
                        .join(" · ")
                        .slice(0, 130)}
                    {!error && missing.length > 0 && " · 缺少" + missing.join("、")}
                  </Text>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${skipped.has(line) ? "恢复" : "跳过"}第 ${line} 行`}
                    onClick={() => skip(line)}
                  >
                    {skipped.has(line) ? "恢复" : "跳过"}
                  </Button>
                </div>
              );
            })}
            {limit < lines.length && (
              <Button variant="ghost" onClick={() => setLimit(limit + 40)}>
                查看更多行
              </Button>
            )}
          </div>
        </>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>
          取消导入
        </Button>
        <Button disabled={!ready || oversized} onClick={() => onApply(rows)}>
          确认导入 {items.length} 个岗位
        </Button>
      </div>
    </div>
  );
}
