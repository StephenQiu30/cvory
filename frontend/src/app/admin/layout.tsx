import type { ReactNode } from "react";
import { BasicLayout } from "@/components/layout/basic-layout";
import { AdminAccess } from "@/components/admin/admin-layout";

export const metadata = { robots: { index: false, follow: false }, title: "平台管理 · 简序" };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <BasicLayout>
      <AdminAccess>{children}</AdminAccess>
    </BasicLayout>
  );
}
