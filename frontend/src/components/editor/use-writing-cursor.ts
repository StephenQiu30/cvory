"use client";

import { useLayoutEffect, useState } from "react";
import type { Cursor } from "@/lib/storage/writing-selection";

// Only keep a selection made inside the active rich-text field. Opening the
// assistant or selecting its own text must not clear the user's selection.
export function useWritingCursor(html: string, scope: string) {
  const [choice, setChoice] = useState<{ html: string; scope: string; cursor: Cursor | number }>();
  useLayoutEffect(() => {
    if (!html) return;
    function read() {
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      const element = node instanceof Element ? node : node.parentElement;
      const field = element?.closest('[contenteditable="true"]');
      if (
        !field?.closest("#editor-fields, #paper-correction") ||
        !field.contains(range.endContainer)
      )
        return;
      if (selection.isCollapsed && !field.contains(document.activeElement)) return;
      const before = range.cloneRange();
      before.selectNodeContents(field);
      before.setEnd(node, range.startOffset);
      const from = before.toString().length;
      setChoice({
        html,
        scope,
        cursor: {
          from,
          to: from + range.toString().length,
          text: field.textContent ?? "",
          atStart: range.startOffset === 0,
        },
      });
    }
    const frame = requestAnimationFrame(read);
    document.addEventListener("selectionchange", read);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", read);
    };
  }, [html, scope]);
  return [
    choice?.html === html && choice.scope === scope ? choice.cursor : 0,
    (cursor: Cursor | number, nextHtml = html) => setChoice({ html: nextHtml, scope, cursor }),
  ] as const;
}
