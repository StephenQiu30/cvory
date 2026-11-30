import { ResumeEditorEntry } from "@/components/editor/resume-editor-entry";

interface ResumePageProps {
  readonly params: Promise<{ readonly id: string }>;
}

export default async function ResumePage({ params }: ResumePageProps) {
  const { id } = await params;
  return <ResumeEditorEntry id={id} />;
}
