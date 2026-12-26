import { BasicLayout } from "@/components/layout/basic-layout";
import { UserManagement } from "@/components/admin/user-management";

export const metadata = { robots: { index: false, follow: false }, title: "用户管理 · 简序" };
export default function UsersPage() {
  return (
    <BasicLayout>
      <UserManagement />
    </BasicLayout>
  );
}
