"use client";

import { useState } from "react";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorAlert } from "@/components/shared/feedback";
import { DialogPanel } from "@/components/shared/dialogs";
import { ImportForm } from "@/components/templates/resume-import-dialog";
import { useResumeImport } from "@/components/templates/use-resume-import";
import { importPrivacy } from "@/lib/storage/import-formats";
import type { LocalResumeDocument, ResumeContent } from "@/lib/contract/contract";

export function EditorImportDialog({
  base,
  onClose,
  onApply,
  restoreFocus,
}: {
  base: LocalResumeDocument;
  onClose: () => void;
  onApply: (content: ResumeContent) => boolean;
  restoreFocus: (event: Event) => void;
}) {
  const importer = useResumeImport(base.template_id);
  const [outdated, setOutdated] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogPanel size={importer.parsed ? "paper" : "large"} onCloseAutoFocus={restoreFocus}>
        <DialogHeader>
          <DialogTitle>{importer.parsed ? "核对导入内容" : "导入到当前简历"}</DialogTitle>
          <DialogDescription>
            {importer.parsed
              ? "核对排版后，确认是否替换当前稿内容。"
              : importPrivacy + " 核对前不会修改当前稿。"}
          </DialogDescription>
        </DialogHeader>
        {outdated && (
          <ErrorAlert title="当前稿已更新" description="请关闭弹窗并重新导入，以免覆盖其他修改。" />
        )}
        <ImportForm
          importer={importer}
          disabled={outdated}
          replacement={{
            style: base.content.style_overrides,
            onApply: (content) => {
              if (onApply(content)) onClose();
              else setOutdated(true);
            },
          }}
        />
      </DialogPanel>
    </Dialog>
  );
}
