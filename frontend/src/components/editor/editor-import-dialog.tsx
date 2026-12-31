"use client";

import { withDraftWrite } from "@/lib/storage/draft-cache";
import { useState } from "react";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusAlert } from "@/components/shared/feedback";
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
      <DialogPanel size={importer.parsed ? "review" : "large"} onCloseAutoFocus={restoreFocus}>
        <DialogHeader>
          <DialogTitle>{importer.parsed ? "核对导入内容" : "导入简历"}</DialogTitle>
          <DialogDescription className={importer.parsed ? "sr-only" : undefined}>
            {importer.parsed ? "默认另存新稿" : importPrivacy}
          </DialogDescription>
        </DialogHeader>
        {outdated && (
          <StatusAlert
            variant="destructive"
            title="无法替换当前稿"
            description="请检查本机空间和最新修改，也可将导入内容另存新稿。"
          />
        )}
        <ImportForm
          importer={importer}
          disabled={outdated && !!importer.parsed}
          replacement={{
            style: base.content.style_overrides,
            onApply: async (content) => {
              if (await withDraftWrite(() => onApply(content))) onClose();
              else setOutdated(true);
            },
          }}
        />
      </DialogPanel>
    </Dialog>
  );
}
