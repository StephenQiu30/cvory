"use client";

import { use, useSyncExternalStore } from "react";
import Link from "next/link";
import { PaperPreview } from "@/components/preview/paper-preview";
import { Button } from "@/components/ui/button";
import {
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";

interface PrintPageProps {
  readonly params: Promise<{ readonly id: string }>;
}

/**
 * Browser-accessible A4 print preview for a local draft (`/print/:id`).
 */
export default function PrintDraftPage({ params }: PrintPageProps) {
  const { id } = use(params);
  const drafts = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  const draft = drafts.find((item) => item.id === id) ?? null;

  if (!draft) {
    return (
      <main
        className="mx-auto grid max-w-xl justify-items-start gap-4 px-4 py-8"
        data-testid="print-empty"
      >
        <h1 className="text-xl font-semibold">此设备上没有这份简历</h1>
        <Button asChild variant="secondary">
          <Link href="/resumes">返回我的简历</Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[210mm] bg-white print:w-[210mm]">
      <style>{`@page { size: A4; margin: 0; } body { margin: 0; background: #ffffff; }`}</style>
      <PaperPreview templateId={draft.template_id} content={draft.content} />
    </main>
  );
}
