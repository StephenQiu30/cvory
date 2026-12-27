"use client";

import { useEffect, useEffectEvent, useState } from "react";

// A drop outside the input must not navigate away and discard the text being edited.
export function useFileDrop(onFiles: (files: FileList) => void, disabled: boolean) {
  const [dragging, setDragging] = useState(false);
  const accept = useEffectEvent((files: FileList) => {
    if (
      !disabled &&
      !document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')
    )
      onFiles(files);
  });
  useEffect(() => {
    function over(event: DragEvent) {
      const data = event.dataTransfer;
      if (!data?.types.includes("Files")) return;
      event.preventDefault();
      const blocked =
        disabled ||
        !!document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]');
      data.dropEffect = blocked ? "none" : "copy";
      setDragging(!blocked);
    }
    function stop() {
      setDragging(false);
    }
    function leave(event: DragEvent) {
      if (!event.relatedTarget) stop();
    }
    function drop(event: DragEvent) {
      stop();
      const files = event.dataTransfer?.files;
      if (!files?.length) return;
      event.preventDefault();
      accept(files);
    }
    window.addEventListener("dragenter", over);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("dragend", stop);
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("dragenter", over);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("dragend", stop);
      window.removeEventListener("blur", stop);
    };
  }, [disabled]);
  return dragging;
}
