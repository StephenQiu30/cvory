"use client";

import { Text } from "@/components/ui/typeset";
import { ReloadAction } from "@/components/shared/notifications";
import Link from "next/link";
import {
  ArrowRight,
  CircleAlert,
  Download,
  Files,
  History,
  LayoutTemplate,
  UsersRound,
} from "lucide-react";
import { getAdminOverview } from "@/api/admin";
import { SectionHeading } from "@/components/layout/headings";
import { EmptyState, LoadingState } from "@/components/shared/feedback";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Item } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { AdminSection } from "./admin-layout";
import { useAdminData } from "./use-admin-data";
import { templateName } from "./labels";
import { LogTable } from "./log-table";

function loadOverview(_: null, options: { signal: AbortSignal }) {
  return getAdminOverview(options);
}

function Summary({ data }: { data: API.AdminOverview }) {
  const metrics = [
    {
      name: "用户总数",
      value: data.users,
      detail: `管理员 ${data.admins} · 停用 ${data.disabled}`,
      href: "/admin/users",
      icon: UsersRound,
    },
    {
      name: "在线简历",
      value: data.resumes,
      detail: `${data.shared} 份公开分享`,
      subLink: "/admin/resumes?filter=shared",
      href: "/admin/resumes?filter=active",
      icon: Files,
    },
    {
      name: "成功导出",
      value: data.exports,
      detail: "近 24 小时",
      href: "/admin/logs?view=exports",
      icon: Download,
    },
    {
      name: "失败请求",
      value: data.failures,
      detail: "近 24 小时",
      href: "/admin/logs?view=failed",
      icon: CircleAlert,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {metrics.map(({ name, value, detail, href, subLink, icon: Icon }) => (
        <Card
          key={name}
          className="hover:bg-muted/40 relative h-full justify-between gap-2 transition-colors"
        >
          <CardHeader>
            <CardDescription>
              <Link
                className="focus-visible:after:ring-ring outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2"
                href={href}
              >
                {name}
              </Link>
            </CardDescription>
            <CardAction>
              <Icon className="text-muted-foreground size-4" aria-hidden />
            </CardAction>
            <CardTitle>
              <Text
                as="span"
                className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl"
              >
                {value.toLocaleString("zh-CN")}
              </Text>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs tabular-nums">
            {subLink ? (
              <Link className="relative underline-offset-4 hover:underline" href={subLink}>
                {detail}
              </Link>
            ) : (
              detail
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function TemplateUsage({ data }: { data: API.AdminOverview }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <SectionHeading>模板使用</SectionHeading>
        <Button asChild variant="ghost" size="sm">
          <Link href="/admin/resumes?filter=active">
            全部简历
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>
      {!data.templates.length ? (
        <EmptyState icon={LayoutTemplate} title="暂无简历" />
      ) : (
        <div className="flex flex-col gap-0.5">
          {data.templates.map(({ template_id, total }) => (
            <Item
              key={template_id}
              asChild
              size="xs"
              className="min-h-11 flex-col items-stretch justify-center"
            >
              <Link href={`/admin/resumes?template=${encodeURIComponent(template_id)}`}>
                <div className="flex justify-between gap-2 text-sm">
                  <Text as="span">{templateName(template_id)}</Text>
                  <Text as="span" muted className="tabular-nums">
                    {total} 份
                  </Text>
                </div>
                <Progress aria-hidden value={(100 * total) / data.resumes} />
              </Link>
            </Item>
          ))}
        </div>
      )}
    </section>
  );
}
export function Overview() {
  const { data, pending, error, refresh } = useAdminData(loadOverview, null);
  return (
    <AdminSection pending={pending} onRefresh={refresh}>
      {error ? (
        <ReloadAction subject="平台概览" onRetry={refresh} />
      ) : !data ? (
        <LoadingState label="正在读取概览" />
      ) : (
        <>
          <Summary data={data} />
          <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)] lg:gap-8">
            <section className="flex min-w-0 flex-col gap-3">
              <div className="flex min-h-8 items-center justify-between">
                <SectionHeading>最近日志</SectionHeading>
                <Button asChild size="sm" variant="ghost">
                  <Link href="/admin/logs">
                    查看全部
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
              </div>
              {data.recent.length ? (
                <LogTable entries={data.recent} compact />
              ) : (
                <EmptyState icon={History} title="暂无日志" />
              )}
            </section>
            <TemplateUsage data={data} />
          </div>
        </>
      )}
    </AdminSection>
  );
}
