"use client";

import { withDraftWrite } from "@/lib/storage/draft-cache";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useToast } from "@/components/shared/notifications";
import type { ResumeContent, SupportedTemplateId } from "@/lib/contract/contract";
import { draftErrorMessage } from "@/lib/storage/draft-error";
import { createLocalDraft } from "@/lib/storage/local-drafts";
import {
  canOpenDirectly,
  importError,
  readPastedResume,
  readResumeFile,
  type ImportCandidate,
} from "@/lib/storage/read-import";

export function useResumeImport(defaultTemplate: SupportedTemplateId) {
  const router = useRouter();
  const toast = useToast();
  const request = useRef<AbortController | null>(null);
  const [opening, navigate] = useTransition();
  const [busy, setBusy] = useState(false);
  const [parsed, setParsed] = useState<ImportCandidate | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function cancel() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setParsed(null);
    toast.dismiss();
  }

  async function create(template: SupportedTemplateId, title: string, content: ResumeContent) {
    if (opening) return;
    try {
      const draft = await withDraftWrite(() => createLocalDraft(template, title, content));
      navigate(() => router.push("/resume/" + draft.id));
    } catch (error) {
      toast.error("无法创建本机草稿", draftErrorMessage(error, "请检查存储权限和剩余空间。"));
    }
  }

  async function read(source: string | File, quick = false) {
    if (request.current || opening || parsed) return;
    const controller = new AbortController();
    request.current = controller;
    toast.dismiss();
    setBusy(true);
    try {
      const candidate =
        typeof source === "string"
          ? readPastedResume(source)
          : await readResumeFile(source, controller.signal);
      if (controller.signal.aborted) return;
      if (quick && canOpenDirectly(candidate)) {
        await create(defaultTemplate, candidate.suggestedTitle, candidate.review.content);
      } else {
        setParsed(candidate);
      }
    } catch (error) {
      if (!controller.signal.aborted) toast.error("未能导入简历", importError(error));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return { busy, opening, read, parsed, cancel, create, defaultTemplate };
}

export type ResumeImport = ReturnType<typeof useResumeImport>;
