import { BasicLayout } from "@/components/layout/basic-layout";
import { CareerWorkspace } from "@/components/career/workspace";
export const metadata = { title: "求职准备", robots: { index: false } };
export default async function CareerPage({
  searchParams,
}: {
  searchParams: Promise<{ resume?: string }>;
}) {
  const { resume } = await searchParams;
  const initialId = typeof resume === "string" && /^[a-f0-9]{32}$/.test(resume) ? resume : "";
  return (
    <BasicLayout>
      <CareerWorkspace initialId={initialId} />
    </BasicLayout>
  );
}
