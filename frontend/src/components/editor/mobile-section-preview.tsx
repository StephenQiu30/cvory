"use client";

import { useLayoutEffect, useRef } from "react";
import { paperSurface } from "@/components/layout/writing-surface";
import { cn } from "@/lib/utils";
import { PaperFrame, PreviewButton } from "@/components/preview/paper-frame";
import { ResumePaper } from "@/components/preview/resume-paper";
import type { ResumeContent, SupportedTemplateId } from "@/lib/contract/contract";
import { selectionFieldId, type PreviewSelection } from "@/lib/storage/authoring";

interface Props {
  content: ResumeContent;
  templateId: SupportedTemplateId;
  selection: PreviewSelection;
  onPreview: () => void;
}

// Keep the current field in view without scrolling the form or moving the caret.
export function MobileSectionPreview({ content, templateId, selection, onPreview }: Props) {
  const clip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = clip.current;
    if (!box) return;
    function follow() {
      const active = document.activeElement;
      if (!active || !box || !active.closest("#editor-fields")) return;
      let field: Element | null | undefined;
      let position = 0.5;
      if (active.matches('[contenteditable="true"]')) {
        const caret = document.getSelection();
        const paragraphs = Array.from(active.querySelectorAll("p"));
        const index = paragraphs.findIndex((p) => p.contains(caret?.focusNode ?? null));
        if (index >= 0 && caret?.focusNode) {
          const range = document.createRange();
          range.selectNodeContents(paragraphs[index]);
          range.setEnd(caret.focusNode, caret.focusOffset);
          position = range.toString().length / Math.max(1, paragraphs[index].textContent.length);
        }
        field =
          box.querySelectorAll(".resume-richtext p")[index] ??
          box.querySelector('[data-field="body"]');
      } else {
        field = Array.from(box.querySelectorAll<HTMLElement>("[data-field]")).find(
          (el) => selectionFieldId({ ...selection, field: el.dataset.field }) === active.id
        );
      }
      const rect = field?.getBoundingClientRect();
      box.scrollTop = rect
        ? rect.top +
          rect.height * position -
          box.getBoundingClientRect().top +
          box.scrollTop -
          box.clientHeight / 2
        : 0;
    }
    follow();
    const fields = document.getElementById("editor-fields");
    fields?.addEventListener("focusin", follow);
    document.addEventListener("selectionchange", follow);
    return () => {
      fields?.removeEventListener("focusin", follow);
      document.removeEventListener("selectionchange", follow);
    };
  }, [selection, content]);
  return (
    <div className={cn(paperSurface, "mx-4 shrink-0 p-2")}>
      <PaperFrame className="relative" aria-label="当前段落实时预览" role="region">
        <div
          key={selection.itemId ?? selection.sectionId}
          ref={clip}
          inert
          aria-hidden
          className="max-h-[clamp(6rem,17dvh,10rem)] overflow-hidden"
        >
          <ResumePaper
            templateId={templateId}
            content={content}
            linkProfiles={false}
            selection={selection}
            excerpt
          />
        </div>
        <PreviewButton label="查看整份简历" onPreview={onPreview} />
      </PaperFrame>
    </div>
  );
}
