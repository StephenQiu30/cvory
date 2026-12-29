"use client";

import type { ReactNode } from "react";
import { SectionHeading } from "@/components/layout/headings";
import type { useAuthoring } from "./use-authoring";

interface Props {
  editor: ReturnType<typeof useAuthoring>;
  tools: ReactNode;
  children: ReactNode;
}

export function SectionForms({ editor, tools, children }: Props) {
  const section = editor.pending?.section ?? editor.section;
  return (
    <div
      id="editor-fields"
      className="@container/form min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-6 xl:px-3"
    >
      <section className="mx-auto flex w-full max-w-[44rem] flex-col">
        <div className="flex min-h-14 items-center gap-1 px-4 pt-3">
          <SectionHeading className="min-w-0 flex-1 truncate">
            {section?.title ?? "基本信息"}
          </SectionHeading>
          {tools}
        </div>
        {children}
      </section>
    </div>
  );
}
