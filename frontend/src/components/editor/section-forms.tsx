"use client";

import type { ReactNode } from "react";
import { WritingHeader } from "./writing-controls";
import { Scroller } from "@/components/ui/scroller";
import type { useAuthoring } from "./use-authoring";

interface Props {
  editor: ReturnType<typeof useAuthoring>;
  tools: ReactNode;
  children: ReactNode;
}

export function SectionForms({ editor, tools, children }: Props) {
  const section = editor.pending?.section ?? editor.section;
  return (
    <Scroller
      size={16}
      id="editor-fields"
      className="@container/form relative min-h-0 flex-1 scroll-pt-16 overscroll-contain px-1 pb-6 xl:px-4"
    >
      <section className="mx-auto flex w-full max-w-[48rem] flex-col">
        <div className="bg-background sticky top-0 z-10 px-4">
          <WritingHeader section={section}>{tools}</WritingHeader>
        </div>
        {children}
      </section>
    </Scroller>
  );
}
