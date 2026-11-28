"use client";

import { use, useSyncExternalStore } from "react";
import { ResumePaper } from "@/components/preview/resume-paper";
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
      <main className="p-8 text-sm text-neutral-500" data-testid="print-empty">
        未找到对应的本地简历草稿，请返回编辑页重试。
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-[210mm] bg-white print:min-h-0">
      <style>{`@page { size: A4; margin: 0; } body { margin: 0; background: #ffffff; }`}</style>
      <ResumePaper templateId={draft.template_id} content={draft.content} printMode />
    </main>
  );
}
