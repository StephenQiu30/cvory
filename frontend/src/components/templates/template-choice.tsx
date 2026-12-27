"use client";

import { createContext, useState, type ReactNode } from "react";
import type { SupportedTemplateId } from "@/lib/contract/contract";

function useChoice() {
  const [templateId, setTemplateId] = useState<SupportedTemplateId>("classic-single");
  const [writing, setWriting] = useState(false);

  function preview(id: SupportedTemplateId) {
    setTemplateId(id);
    const heading = document.getElementById("studio-title");
    heading?.focus({ preventScroll: true });
    heading?.closest("section")?.scrollIntoView({ block: "start" });
  }

  return { templateId, setTemplateId, setWriting, tryTemplate: writing ? preview : undefined };
}

// Only share the template selection with the header. The pasted text stays in the composer.
export const TemplateChoice = createContext<ReturnType<typeof useChoice> | null>(null);

export function HomeTemplateChoice({ children }: { children: ReactNode }) {
  const choice = useChoice();
  return <TemplateChoice value={choice}>{children}</TemplateChoice>;
}
