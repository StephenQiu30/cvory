"use client";
import { EditorCard } from "@/components/layout/editor-card";
import { BasicLayout } from "@/components/layout/basic-layout";

import type { ReactNode } from "react";
import { Eye, FilePenLine, ListTree, SlidersHorizontal } from "lucide-react";

import { WorkspaceTab } from "@/components/shared/view-switcher";
import { Tabs, TabsContent, TabsList } from "@/components/ui/tabs";
import { Sheet, SheetTitle, SheetContent, SheetHeader } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { writingColumns } from "./writing-surface";
import { useScreenLayout } from "./use-screen-layout";

export { useScreenLayout as useEditorLayout };

const tabs = [
  { value: "sections", label: "章节", icon: ListTree },
  { value: "edit", label: "填写", icon: FilePenLine },
  { value: "preview", label: "预览", icon: Eye },
  { value: "style", label: "排版", icon: SlidersHorizontal },
] as const;
export type EditorTab = (typeof tabs)[number]["value"];
interface LayoutProps {
  layout: ReturnType<typeof useScreenLayout>;
  tab: EditorTab;
  onTabChange: (value: EditorTab) => void;
  rail: boolean;
  setRail: (show: boolean) => void;
  focusMode: boolean;
  toolbar: ReactNode;
  sections: ReactNode;
  edit: ReactNode;
  preview: ReactNode;
  style: ReactNode;
}
export function EditorLayout({
  layout,
  tab,
  onTabChange,
  rail,
  setRail,
  focusMode,
  toolbar,
  ...panes
}: LayoutProps) {
  const desktop = layout !== "mobile";
  const expanded = layout === "wide" && rail;
  const mobile = !desktop && !focusMode;
  const view = (
    <BasicLayout
      mode="editor"
      toolbar={
        !focusMode && (
          <>
            <h1 className="sr-only">编辑简历</h1>
            {toolbar}
          </>
        )
      }
      footer={
        mobile && (
          <TabsList
            aria-label="工作台视图"
            className="mx-auto flex min-h-12 w-full max-w-xl gap-1 bg-transparent p-0"
          >
            {tabs.map(({ value, label, icon: Icon }) => (
              <WorkspaceTab key={value} value={value}>
                <Icon aria-hidden />
                {label}
              </WorkspaceTab>
            ))}
          </TabsList>
        )
      }
    >
      {focusMode ? (
        panes.preview
      ) : desktop ? (
        <div className="bg-muted/80 flex min-h-0 flex-1 p-3 xl:p-4">
          <div className="mx-auto flex min-h-0 w-full max-w-[112rem] gap-3 xl:gap-4">
            {expanded && (
              <EditorCard
                role="complementary"
                aria-label="简历章节"
                className="w-52 shrink-0 p-2 xl:w-56 xl:p-3"
              >
                {panes.sections}
              </EditorCard>
            )}
            {layout === "compact" && (
              <Sheet open={rail} onOpenChange={setRail}>
                <SheetContent
                  side="left"
                  aria-describedby={undefined}
                  className="w-72 gap-0 px-4 pb-5"
                >
                  <SheetHeader>
                    <SheetTitle className="sr-only">章节导航</SheetTitle>
                  </SheetHeader>
                  {panes.sections}
                </SheetContent>
              </Sheet>
            )}
            <div className={cn(writingColumns, "min-h-0 flex-1 grid-rows-[minmax(0,1fr)]")}>
              <section aria-label="简历填写区" className="flex min-h-0 min-w-0 flex-col gap-2">
                {panes.edit}
              </section>
              {panes.preview}
            </div>
          </div>
        </div>
      ) : (
        <>
          {tabs.map(({ value }) => (
            <TabsContent
              key={value}
              value={value}
              className={cn(
                "min-h-0 min-w-0 flex-1 flex-col data-active:flex",
                value === "sections" && "mx-auto w-full max-w-lg gap-4 px-4 pt-4 pb-3"
              )}
            >
              {panes[value]}
            </TabsContent>
          ))}
        </>
      )}
    </BasicLayout>
  );
  return mobile ? (
    <Tabs
      value={tab}
      onValueChange={(v) => onTabChange(v as EditorTab)}
      className="min-h-0 flex-1 gap-0"
    >
      {view}
    </Tabs>
  ) : (
    view
  );
}
