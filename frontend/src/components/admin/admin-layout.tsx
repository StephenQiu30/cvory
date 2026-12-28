"use client";

import { PageSection } from "@/components/layout/page-section";
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartNoAxesCombined,
  Files,
  Logs,
  RefreshCw,
  Settings2,
  Shield,
  UsersRound,
} from "lucide-react";
import { LoginButton } from "@/components/auth/auth-dialog";
import { CountBadge, PageHeader } from "@/components/layout/headings";
import { EmptyState } from "@/components/shared/feedback";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import {
  getServerAuthSession,
  getStoredAuthSession,
  subscribeAuthSession,
} from "@/lib/auth-session";

const AdminId = createContext("");
export function useAdminId() {
  return useContext(AdminId);
}

export function AdminAccess({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  if (session?.user.role !== "admin") {
    return (
      <EmptyState icon={Shield} title={session ? "仅管理员可访问" : "请使用管理员账号登录"}>
        {session ? (
          <Button asChild variant="outline">
            <Link href="/">返回首页</Link>
          </Button>
        ) : (
          <LoginButton description="使用管理员账号访问管理后台。" />
        )}
      </EmptyState>
    );
  }
  return (
    <AdminId.Provider value={session.user.id} key={session.user.id}>
      {children}
    </AdminId.Provider>
  );
}

const sections = [
  { href: "/admin", label: "概览", icon: ChartNoAxesCombined },
  { href: "/admin/users", label: "用户", icon: UsersRound },
  { href: "/admin/resumes", label: "简历", icon: Files },
  { href: "/admin/logs", label: "日志", icon: Logs },
  { href: "/admin/system", label: "系统", icon: Settings2 },
];

export function AdminSection({
  children,
  pending,
  onRefresh,
  count,
}: {
  children: ReactNode;
  pending: boolean;
  onRefresh: () => void;
  count?: string;
}) {
  const path = usePathname();
  return (
    <PageSection aria-labelledby="admin-heading">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-4 lg:gap-x-8">
        <PageHeader id="admin-heading" title="平台管理" />
        <nav
          aria-label="平台管理"
          className="order-last grid w-full grid-cols-5 gap-1 min-[821px]:order-none min-[821px]:flex min-[821px]:w-auto"
        >
          {sections.map(({ href, label, icon: Icon }) => (
            <Button
              asChild
              key={href}
              variant={path === href ? "secondary" : "ghost"}
              size="lg"
              className="mobile-control min-w-0 max-sm:px-1"
            >
              <Link href={href} aria-current={path === href ? "page" : undefined}>
                <Icon aria-hidden data-icon="inline-start" className="hidden sm:inline" />
                {label}
              </Link>
            </Button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {count && <CountBadge count={count} />}
          <PendingButton
            type="button"
            className="mobile-icon"
            variant="outline"
            size="icon"
            aria-label="刷新"
            title="刷新"
            busy={pending}
            icon={<RefreshCw />}
            onClick={onRefresh}
          />
        </div>
      </div>
      {children}
    </PageSection>
  );
}
