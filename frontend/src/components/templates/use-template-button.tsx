"use client";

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
import type { SupportedTemplateId } from "@/lib/contract/contract";
import { createLocalDraft } from "@/lib/storage/local-drafts";

export function UseTemplateButton({ templateId }: { templateId: SupportedTemplateId }) {
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);
  const [opening, startNavigation] = useTransition();
  const [failed, setFailed] = useState(false);

  function createDraft() {
    if (opening) return;
    try {
      const draft = createLocalDraft(templateId);
      startNavigation(() => router.push(`/resume/${draft.id}`));
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <Button ref={button} disabled={opening} onClick={createDraft}>
        使用模板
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
