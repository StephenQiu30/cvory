import { ResumeEditorEntry } from "@/components/editor/resume-editor-entry";

interface ResumePageProps {
  readonly searchParams: Promise<{ panel?: string | string[] }>;
  readonly params: Promise<{ readonly id: string }>;
}

export default async function ResumePage({ params, searchParams }: ResumePageProps) {
  const { id } = await params;
  return <ResumeEditorEntry id={id} openShare={(await searchParams).panel === "share"} />;
}
