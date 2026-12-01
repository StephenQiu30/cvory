import type { Metadata } from "next";
import { AccountDetails } from "@/components/auth/account-details";
import { BasicLayout } from "@/components/layout/basic-layout";

export const metadata: Metadata = { title: "我的账号 · 简序" };
export default function AccountPage() {
  return (
    <BasicLayout muted>
      <div className="flex flex-1 items-center justify-center">
        <AccountDetails />
      </div>
    </BasicLayout>
  );
}
