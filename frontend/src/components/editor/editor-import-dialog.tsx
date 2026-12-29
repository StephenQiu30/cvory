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
              ? "选择另存新稿或替换当前稿，核对排版后再确认。"
              : importPrivacy + " 核对前不会修改当前稿。"}
          </DialogDescription>
        </DialogHeader>
        {outdated && (
          <ErrorAlert
            title="无法替换当前稿"
            description="请检查本机空间和最新修改，也可将导入内容另存新稿。"
          />
        )}
        <ImportForm
          importer={importer}
          disabled={outdated && !!importer.parsed}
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
