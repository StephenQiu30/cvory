"use client";

import { queryPlatformLogs } from "@/api/admin";
import { AdminList, ListFilter } from "./admin-list";
import { categories } from "./labels";
import { LogTable } from "./log-table";

const defaults: API.LogQuery = {
  page: 1,
  search: "",
  category: "all",
  result: "all",
  period: "all",
};

export function LogManagement({ view }: { view?: string }) {
  const initial: API.LogQuery =
    view === "failed"
      ? { ...defaults, period: "day", result: "failed" }
      : view === "exports"
        ? { ...defaults, category: "export", period: "day", result: "success" }
        : defaults;
  return (
    <AdminList
      key={view}
      title="日志"
      unit="条"
      placeholder="搜索账号、对象或接口"
      loader={queryPlatformLogs}
      initial={initial}
      defaults={defaults}
      filters={(query, change) => (
        <>
          <ListFilter
            icon
            label="日志分类"
            value={query.category}
            options={{ all: "全部分类", ...categories, export: "成品导出" }}
            onChange={(category) => change({ category })}
          />
          <ListFilter
            label="操作结果"
            value={query.result}
            options={{ all: "全部结果", success: "成功", failed: "失败" }}
            onChange={(result) => change({ result })}
          />
          <ListFilter
            label="时间范围"
            value={query.period}
            options={{ all: "全部时间", day: "近 24 小时", week: "近 7 天", month: "近 30 天" }}
            onChange={(period) => change({ period })}
          />
        </>
      )}
    >
      {(data) => <LogTable entries={data.logs} />}
    </AdminList>
  );
}
