import { LogManagement } from "@/components/admin/log-management";
export const metadata = { title: "平台日志 · 简序" };
export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  return <LogManagement view={view} />;
}
