"use client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createLocalDraft } from "@/lib/storage/local-drafts";
import type { SupportedTemplateId } from "@/lib/contract/contract";

export function UseTemplateButton({ templateId }: { templateId: SupportedTemplateId }) {
  const router = useRouter();
  return (
    <Button
      onClick={() => {
        const draft = createLocalDraft(templateId);
        router.push(`/resume/${draft.id}`);
      }}
    >
      使用模板
    </Button>
  );
}
