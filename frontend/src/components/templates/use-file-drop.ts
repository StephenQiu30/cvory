"use client";

import { useEffect, useEffectEvent, useState, type RefObject } from "react";

// A drop outside the input must not navigate away and discard the text being edited.
export function useFileDrop(
  onFiles: (files: FileList) => void,
  disabled: boolean,
  zone?: RefObject<HTMLElement | null>
) {
  const [dragging, setDragging] = useState(false);
  const accept = useEffectEvent((files: FileList) => onFiles(files));
  useEffect(() => {
    function blocked(target: EventTarget | null) {
      if (disabled) return true;
      const modal = document.querySelector(
        '[aria-modal="true"], [role="dialog"][data-state="open"]'
      );
      if (!zone) return !!modal;
      return (
        !(target instanceof Node && zone.current?.contains(target)) ||
        !!(modal && !modal.contains(zone.current))
      );
    }

    function over(event: DragEvent) {
      const data = event.dataTransfer;
      if (!data?.types.includes("Files")) return;
      event.preventDefault();
      const allowed = !blocked(event.target);
      data.dropEffect = allowed ? "copy" : "none";
      setDragging(allowed);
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
      if (!blocked(event.target)) accept(files);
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
  }, [disabled, zone]);
  return dragging;
}
