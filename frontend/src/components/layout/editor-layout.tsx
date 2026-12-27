"use client";
import { BasicLayout } from "@/components/layout/basic-layout";

import type { ReactNode } from "react";
import { Eye, FilePenLine, ListTree, SlidersHorizontal } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetTitle, SheetContent, SheetHeader } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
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
  notice: ReactNode;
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
  notice,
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
      notice={notice}
      footer={
        mobile && (
          <TabsList aria-label="工作台视图" className="min-h-14 w-full">
            {tabs.map(({ value, label, icon: Icon }) => (
              <TabsTrigger key={value} value={value} className="flex-col gap-0.5">
                <Icon aria-hidden />
                <span className="text-xs">{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        )
      }
    >
      {focusMode ? (
        panes.preview
      ) : desktop ? (
        <div className="bg-muted/45 flex min-h-0 w-full min-w-0 flex-1">
          {expanded && (
            <aside
              aria-label="简历章节"
              className="bg-background my-3 ml-3 flex min-h-0 w-[clamp(12.5rem,13vw,15rem)] shrink-0 flex-col rounded-xl border px-2 pt-2 pb-3 xl:mt-5 xl:mb-5 xl:ml-5 xl:px-3"
            >
              {panes.sections}
            </aside>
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
          <div className="flex min-h-0 min-w-0 flex-1 justify-center">
            <div className="grid min-h-0 w-full max-w-[104rem] grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] gap-3 px-3 pt-3 xl:gap-5 xl:px-5 xl:pt-5 2xl:gap-6 2xl:px-6">
              {panes.edit}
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
