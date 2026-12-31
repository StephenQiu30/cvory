import { Text } from "@/components/ui/typeset";
import { IconButton } from "@/components/shared/icon-button";
import { ChevronRight } from "lucide-react";
import { ManagementTable } from "@/components/layout/management-table";
import { DialogPanel } from "@/components/shared/dialogs";
import { Timestamp } from "@/components/shared/timestamp";

import { Dialog, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { categories, describeLog } from "./labels";
import { StatusBadge } from "./status-badge";
import { cn } from "@/lib/utils";

const elapsed = (log: API.PlatformLog) =>
  log.duration_ms === null ? "—" : `${log.duration_ms} ms`;

function LogDetails({ entry }: { entry: API.PlatformLog }) {
  const { label, actor, target } = describeLog(entry);
  const fields = [
    ["时间", <Timestamp key="timestamp" value={entry.created_at} showSeconds />],
    ["分类", categories[entry.category]],
    ["操作人", actor],
    ["对象", target || "—"],
    ["结果", <StatusBadge key="status" state={entry.status < 400 ? "success" : "failed"} />],
    ["接口", entry.endpoint ?? "—"],
    ["状态码", entry.endpoint ? entry.status : "—"],
    ["耗时", elapsed(entry)],
    ["记录 ID", entry.id],
  ] as const;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <IconButton label={`查看日志详情，${label}`} title="查看详情">
          <ChevronRight />
        </IconButton>
      </DialogTrigger>
      <DialogPanel aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-3 text-sm">
          {fields.map(([key, value]) => (
            <div key={key} className="contents">
              <dt className="text-muted-foreground">{key}</dt>
              <dd className="wrap-anywhere tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </DialogPanel>
    </Dialog>
  );
}

export function LogTable({
  entries,
  compact = false,
}: {
  entries: API.PlatformLog[];
  compact?: boolean;
}) {
  const actorColumn = compact ? "hidden sm:table-cell" : "hidden md:table-cell";
  const timeColumn = compact ? "hidden xl:table-cell" : "hidden lg:table-cell";
  return (
    <ManagementTable label={compact ? "最近日志" : "平台日志"}>
      <TableHeader>
        <TableRow>
          <TableHead>操作</TableHead>
          {!compact && <TableHead className="hidden sm:table-cell">分类</TableHead>}
          <TableHead className={actorColumn}>操作人</TableHead>
          {!compact && <TableHead className="hidden min-[1081px]:table-cell">对象</TableHead>}
          <TableHead>结果</TableHead>
          <TableHead className={timeColumn}>时间</TableHead>
          {!compact && <TableHead className="hidden xl:table-cell">耗时</TableHead>}
          <TableHead>
            <Text as="span" className="sr-only">
              详情
            </Text>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map((entry) => {
          const { label, actor, target } = describeLog(entry);
          return (
            <TableRow key={entry.id}>
              <TableCell
                className={cn("min-w-0 whitespace-normal", compact ? "sm:w-[25%]" : "md:w-[21%]")}
              >
                <div className="flex flex-col gap-0.5">
                  <Text as="span" medium>
                    {label}
                  </Text>
                  <Text
                    as="span"
                    muted
                    size="xs"
                    className={cn("break-all", compact ? "sm:hidden" : "md:hidden")}
                  >
                    {actor}
                  </Text>
                  <Text as="span" size="xs" className={compact ? "xl:hidden" : "lg:hidden"}>
                    <Timestamp value={entry.created_at} />
                  </Text>
                </div>
              </TableCell>
              {!compact && (
                <TableCell className="hidden sm:table-cell">{categories[entry.category]}</TableCell>
              )}
              <TableCell className={cn(actorColumn, "break-all whitespace-normal")}>
                {actor}
              </TableCell>
              {!compact && (
                <TableCell
                  className="hidden max-w-52 truncate min-[1081px]:table-cell"
                  title={target}
                >
                  {target || "—"}
                </TableCell>
              )}
              <TableCell>
                <StatusBadge state={entry.status < 400 ? "success" : "failed"} />
              </TableCell>
              <TableCell className={timeColumn}>
                <Timestamp value={entry.created_at} />
              </TableCell>
              {!compact && (
                <TableCell className="text-muted-foreground hidden tabular-nums xl:table-cell">
                  {elapsed(entry)}
                </TableCell>
              )}
              <TableCell className="w-12 text-right">
                <LogDetails entry={entry} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </ManagementTable>
  );
}
