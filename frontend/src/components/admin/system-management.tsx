"use client";
import { Text } from "@/components/ui/typeset";
import { ReloadAction } from "@/components/shared/notifications";
import { useRef } from "react";
import { Database, HardDrive, Server, Printer, FileDown, UserPlus, Link2 } from "lucide-react";
import { getSystemStatus, updatePlatformSetting } from "@/api/admin";
import { ProviderLabel } from "@/components/auth/account-identity";
import { SectionHeading } from "@/components/layout/headings";
import { ManagementTable } from "@/components/layout/management-table";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { LoadingState } from "@/components/shared/feedback";
import { Timestamp } from "@/components/shared/timestamp";
import {
  ItemGroup,
  Item,
  ItemMedia,
  ItemContent,
  ItemTitle,
  ItemActions,
} from "@/components/ui/item";
import { TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { AdminSection } from "./admin-layout";
import { useAdminData, useAdminAction } from "./use-admin-data";
import { settingLabels } from "./labels";
import { StatusBadge } from "./status-badge";

const services = {
  postgres: { name: "PostgreSQL", icon: Database },
  redis: { name: "Redis", icon: Server },
  storage: { name: "对象存储", icon: HardDrive },
  kafka: { name: "Kafka 消费", icon: Server },
  chromium: { name: "Chromium", icon: Printer },
  print: { name: "打印页面", icon: Printer },
};
const features = {
  registration: {
    icon: UserPlus,
    on: "首次使用 GitHub 或 Google 登录时可以创建账号。",
    off: "暂停创建新账号，已有账号仍可登录。",
  },
  sharing: {
    icon: Link2,
    on: "恢复创建公开链接，未撤销的链接将重新可用。",
    off: "暂停创建和访问公开链接。恢复后，未撤销的链接会重新可用。",
  },
  exports: {
    icon: FileDown,
    on: "恢复 PDF、Word 和图片导出。",
    off: "暂停 PDF、Word 和 PNG 导出。",
  },
};
function loadSystem(_: null, options: { signal: AbortSignal }) {
  return getSystemStatus(options);
}
function ServiceName({ service }: { service: API.ServiceCheck["service"] }) {
  if (service === "github" || service === "google") return <ProviderLabel provider={service} />;
  const { name, icon: Icon } = services[service];
  return (
    <Text as="span" className="inline-flex items-center gap-2">
      <Icon aria-hidden className="text-muted-foreground size-4" />
      {name}
    </Text>
  );
}

function FeatureSwitch({
  setting,
  refresh,
}: {
  setting: API.PlatformSetting;
  refresh: () => void;
}) {
  const { key, enabled } = setting;
  const trigger = useRef<HTMLButtonElement>(null);
  const { select, selection, dialog } = useAdminAction<API.PlatformSetting>(
    (value) => updatePlatformSetting(value),
    refresh
  );
  const label = settingLabels[key];
  const { icon: Icon, on, off } = features[key];
  return (
    <Item role="listitem" variant="outline">
      <ItemMedia>
        <Icon aria-hidden className="size-4" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{label}</ItemTitle>
      </ItemContent>
      <ItemActions>
        <Switch
          ref={trigger}
          aria-label={label}
          checked={enabled}
          disabled={dialog.busy}
          onCheckedChange={(next) => select({ ...setting, enabled: next })}
        />
      </ItemActions>
      {selection && (
        <ConfirmDialog
          {...dialog}
          title={(enabled ? "暂停" : "开启") + label}
          description={enabled ? off : on}
          destructive={enabled}
          confirmLabel={enabled ? "暂停" : "开启"}
          onCloseAutoFocus={(event) => {
            if (trigger.current?.isConnected) {
              event.preventDefault();
              trigger.current.focus();
            }
          }}
        />
      )}
    </Item>
  );
}

export function SystemManagement() {
  const { data, error, pending, refresh } = useAdminData(loadSystem, null);
  return (
    <AdminSection pending={pending} onRefresh={refresh}>
      {error ? (
        <ReloadAction subject="系统状态" onRetry={refresh} />
      ) : !data ? (
        <LoadingState label="正在检查服务" />
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
          <section className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <SectionHeading>运行状态</SectionHeading>
              <Timestamp value={data.checked_at} showSeconds />
            </div>
            <ManagementTable label="服务状态">
              <TableHeader>
                <TableRow>
                  <TableHead>服务</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead className="text-right">延迟</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.checks.map((row) => (
                  <TableRow key={row.service}>
                    <TableCell>
                      <ServiceName service={row.service} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge state={row.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground text-right tabular-nums">
                      {row.latency_ms === null ? "—" : `${row.latency_ms} ms`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </ManagementTable>
          </section>
          <section className="flex min-w-0 flex-col gap-4">
            <SectionHeading>平台设置</SectionHeading>
            <ItemGroup>
              {data.settings.map((setting) => (
                <FeatureSwitch key={setting.key} setting={setting} refresh={refresh} />
              ))}
            </ItemGroup>
            <SectionHeading className="mt-2">导出队列</SectionHeading>
            <dl className="grid grid-cols-2 gap-4">
              {[
                ["处理中", data.running],
                ["排队中", data.queued],
                ["本小时渲染成功", data.render_success ?? "暂无数据"],
                ["本小时渲染失败", data.render_failed ?? "暂无数据"],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col gap-1">
                  <dt className="text-muted-foreground text-sm">{label}</dt>
                  <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
    </AdminSection>
  );
}
