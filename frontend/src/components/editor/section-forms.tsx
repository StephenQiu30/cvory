"use client";

import { EditorCard } from "@/components/layout/editor-card";
import type { ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { SectionHeading } from "@/components/layout/headings";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { SectionIcon } from "./section-list";
import type { useAuthoring } from "./use-authoring";

interface Props {
  editor: ReturnType<typeof useAuthoring>;
  tools: ReactNode;
  children: ReactNode;
}

// Only mount one form. The outline and the paper both select the same entry.
export function SectionForms({ editor, tools, children }: Props) {
  const groups = [
    { id: "basics", type: "basics" as const, title: "基本信息" },
    ...editor.content.sections.filter((s) => s.visible),
  ];
  return (
    <div
      id="editor-fields"
      className="@container/form min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-1 pb-2"
    >
      {groups.map(({ id, title, type }) => {
        const active = editor.selection.sectionId === id;
        const open = active && !editor.folded;
        return (
          <Collapsible
            key={id}
            open={open}
            data-active-form={open || undefined}
            asChild
            onOpenChange={(next) => {
              if (active) editor.setFolded(!next);
              else editor.select({ sectionId: id });
            }}
          >
            <EditorCard>
              <div className="flex min-h-12 items-center gap-1 px-2">
                <SectionHeading size="compact" className="min-w-0 flex-1">
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      className="aria-expanded:hover:bg-muted w-full min-w-0 justify-start text-sm font-semibold aria-expanded:bg-transparent aria-expanded:text-lg"
                      aria-label={(open ? "收起" : "展开") + title + "表单"}
                    >
                      <SectionIcon type={type} dataIcon="inline-start" />
                      <span className="truncate">{title}</span>
                      {open ? (
                        <ChevronDown className="ml-auto" />
                      ) : (
                        <ChevronRight className="ml-auto" />
                      )}
                    </Button>
                  </CollapsibleTrigger>
                </SectionHeading>
                {open && tools}
              </div>
              <CollapsibleContent className="pt-1">{open && children}</CollapsibleContent>
            </EditorCard>
          </Collapsible>
        );
      })}
    </div>
  );
}
