"use client";

import { Plus } from "lucide-react";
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
import { createLocalDraft } from "@/lib/storage/local-drafts";
import { hasStyleOverrides } from "@/lib/templates/presets";

export function UseTemplateButton({
  templateId,
  styleOverrides,
  prominent = false,
  label = "使用模板",
}: {
  templateId: SupportedTemplateId;
  styleOverrides?: StyleOverrides;
  prominent?: boolean;
  label?: string;
}) {
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);
  const [opening, startNavigation] = useTransition();
  const [failed, setFailed] = useState(false);

  function createDraft() {
    if (opening) return;
    try {
      const baseContent = createEmptyResumeContent();
      const content =
        styleOverrides && hasStyleOverrides(styleOverrides)
          ? { ...baseContent, style_overrides: styleOverrides }
          : baseContent;
      const draft = createLocalDraft(templateId, "未命名简历", content);
      startNavigation(() => router.push(`/resume/${draft.id}`));
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <Button
        size={prominent ? "lg" : "default"}
        ref={button}
        disabled={opening}
        onClick={createDraft}
      >
        {opening ? <Spinner data-icon="inline-start" /> : <Plus data-icon="inline-start" />}
        {opening ? "正在创建…" : label}
      </Button>
      <AlertDialog open={failed} onOpenChange={setFailed}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            button.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>无法创建本机草稿</AlertDialogTitle>
            <AlertDialogDescription>
              请检查浏览器是否允许本机存储，以及设备是否还有可用空间，再试一次。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>知道了</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
