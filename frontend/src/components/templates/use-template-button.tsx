"use client";

import { PenLine, type LucideIcon } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  createEmptyResumeContent,
  type StyleOverrides,
  type SupportedTemplateId,
} from "@/lib/contract/contract";
import { editableSample, type Example } from "@/lib/templates/samples";
import { draftStorageIssue } from "@/lib/storage/draft-cache";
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
}: {
  templateId: SupportedTemplateId;
  styleOverrides?: StyleOverrides;
  prominent?: boolean;
  label?: string;
  icon?: LucideIcon;
  className?: string;
  example?: Example;
}) {
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);
  const [opening, startNavigation] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  async function createDraft() {
    if (opening || loading) return;
    setLoading(true);
    try {
      const baseContent = example ? await editableSample(example) : createEmptyResumeContent();
      const content =
        styleOverrides && hasStyleOverrides(styleOverrides)
          ? { ...baseContent, style_overrides: styleOverrides }
          : baseContent;
      const draft = createLocalDraft(
        templateId,
        example ? content.basics.full_name + " · 示例稿" : "未命名简历",
        content
      );
      if (example) {
        try {
          sessionStorage.setItem("cvory:example:" + draft.id, example);
        } catch {
          /* The draft itself is already stored. */
        }
      }
      startNavigation(() => router.push(`/resume/${draft.id}`));
    } catch {
      setError(
        draftStorageIssue() ??
          (example
            ? "请检查网络连接和本机存储空间后重试。"
            : "请检查浏览器是否允许本机存储，以及设备是否还有可用空间。")
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        size={prominent ? "lg" : "default"}
        variant={example ? "ghost" : prominent ? "default" : "outline"}
        className={cn("max-[820px]:min-h-11", className)}
        ref={button}
        disabled={opening || loading}
        onClick={createDraft}
      >
        {opening || loading ? (
          <Spinner data-icon="inline-start" />
        ) : example ? (
          <PenLine data-icon="inline-start" />
        ) : Icon ? (
          <Icon data-icon="inline-start" />
        ) : null}
        {opening || loading ? "正在创建…" : example ? "试写示例" : label}
      </Button>
      <AlertDialog
        open={!!error}
        onOpenChange={(open) => {
          if (!open) setError(null);
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            button.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>无法创建本机草稿</AlertDialogTitle>
            <AlertDialogDescription>{error}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>知道了</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
