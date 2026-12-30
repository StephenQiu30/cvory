"use client";

import { withDraftWrite } from "@/lib/storage/draft-cache";
import { draftErrorMessage } from "@/lib/storage/draft-error";
import { PenLine, type LucideIcon } from "lucide-react";
import { useToast } from "@/components/shared/notifications";
import { PendingButton } from "@/components/shared/pending-button";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  type ResumeContent,
  type StyleOverrides,
  type SupportedTemplateId,
} from "@/lib/contract/contract";
import { blankResume, editableSample, type Example } from "@/lib/templates/samples";
import { createLocalDraft } from "@/lib/storage/local-drafts";
import { cn } from "@/lib/utils";
import { hasStyleOverrides } from "@/lib/templates/presets";

export function UseTemplateButton({
  templateId,
  styleOverrides,
  prominent = false,
  label = "用此模板",
  icon: Icon,
  className,
  example,
  sampleContent,
  busy = false,
  starter,
}: {
  templateId: SupportedTemplateId;
  styleOverrides?: StyleOverrides;
  prominent?: boolean;
  label?: string;
  icon?: LucideIcon;
  className?: string;
  example?: Example;
  sampleContent?: ResumeContent;
  busy?: boolean;
  starter?: Example;
}) {
  const router = useRouter();
  const [opening, startNavigation] = useTransition();
  const toast = useToast();

  const [loading, setLoading] = useState(false);
  async function createDraft() {
    if (opening || loading) return;
    toast.dismiss();
    setLoading(true);
    try {
      const baseContent =
        sampleContent ?? (example ? await editableSample(example) : blankResume(starter));
      const content =
        styleOverrides && hasStyleOverrides(styleOverrides)
          ? { ...baseContent, style_overrides: styleOverrides }
          : baseContent;
      const draft = await withDraftWrite(() =>
        createLocalDraft(
          templateId,
          example ? content.basics.full_name + " · 示例稿" : "未命名简历",
          content
        )
      );
      if (example) {
        try {
          sessionStorage.setItem("cvory:example:" + draft.id, example);
        } catch {
          /* The draft itself is already stored. */
        }
      }
      startNavigation(() => router.push(`/resume/${draft.id}`));
    } catch (cause) {
      toast.error(
        "无法创建本机草稿",
        draftErrorMessage(
          cause,
          example ? "示例未能加载，请检查网络后重试。" : "请检查存储权限和剩余空间。"
        )
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <PendingButton
      size={prominent ? "lg" : "default"}
      variant={example ? "ghost" : prominent ? "default" : "secondary"}
      className={cn("mobile-control", className)}
      busy={busy || opening || loading}
      icon={example ? <PenLine data-icon="inline-start" /> : null}
      onClick={createDraft}
    >
      {opening || loading ? "正在创建…" : sampleContent ? label : example ? "试写示例" : label}
      {!loading && !opening && !example && Icon && <Icon data-icon="inline-end" />}
    </PendingButton>
  );
}
