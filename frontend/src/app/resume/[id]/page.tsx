import { ResumeEditorWorkspace } from "@/components/editor/resume-editor-workspace";

interface ResumePageProps {
  readonly params: Promise<{ readonly id: string }>;
}

export default async function ResumePage({ params }: ResumePageProps) {
  const { id } = await params;
  return <ResumeEditorWorkspace key={id} docId={id} />;
}
