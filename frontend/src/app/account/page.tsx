import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/headings";
import { AccountDetails } from "@/components/auth/account-details";
import { BasicLayout } from "@/components/layout/basic-layout";

export const metadata: Metadata = { title: "我的账号 · 简序" };
export default function AccountPage() {
  return (
    <BasicLayout>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <PageHeader title="我的账号" />
        <AccountDetails />
      </div>
    </BasicLayout>
  );
}
