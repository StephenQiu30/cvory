import { ResumeManagement } from "@/components/admin/resume-management";
export const metadata = { title: "简历与分享 · 简序" };
export default async function ResumesPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string; filter?: string }>;
}) {
  const { template, filter } = await searchParams;
  return <ResumeManagement template={template} filter={filter} />;
}
