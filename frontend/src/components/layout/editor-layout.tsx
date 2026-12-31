"use client";
import { Heading } from "@/components/ui/typeset";
import { BasicLayout } from "@/components/layout/basic-layout";

import type { CSSProperties, ReactNode } from "react";
import { Eye, FilePenLine, ListTree, SlidersHorizontal } from "lucide-react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetTitle, SheetContent, SheetHeader } from "@/components/ui/sheet";
import { Sidebar, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { writingColumns } from "./writing-surface";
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
  const wide = layout === "wide";
  const mobile = !desktop && !focusMode;
  // Keep the sidebar inside the work area and reserve Ctrl/Cmd+B for the text editor.
  const sections = (
    <TooltipProvider delayDuration={250}>
      <SidebarProvider
        open={!wide || rail}
        onOpenChange={wide ? setRail : undefined}
        keyboardShortcut={null}
        className={cn("min-h-0", wide ? "relative w-auto shrink-0" : "flex-1")}
        style={{ "--sidebar-width": "clamp(13.5rem, 16vw, 15rem)" } as CSSProperties}
      >
        <Sidebar
          role="complementary"
          aria-label="简历章节"
          collapsible={wide ? "icon" : "none"}
          className={
            wide
              ? "[&_[data-slot=sidebar-inner]]:bg-background absolute h-full group-data-[side=left]:border-r-0 [&_[data-slot=sidebar-inner]]:rounded-xl"
              : "min-h-0 w-full"
          }
        >
          {panes.sections}
        </Sidebar>
      </SidebarProvider>
    </TooltipProvider>
  );
  const view = (
    <BasicLayout
      mode="editor"
      toolbar={
        !focusMode && (
          <>
            <Heading as="h1" className="sr-only">
              编辑简历
            </Heading>
            {toolbar}
          </>
        )
      }
      footer={
        mobile && (
          <div className="mx-auto flex w-full max-w-xl items-center">
            <TabsList aria-label="工作台视图" className="flex min-h-12 min-w-0 flex-1 gap-1">
              {tabs.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  className="min-h-11 px-1 max-[359px]:flex-col max-[359px]:gap-0.5 max-[359px]:text-xs"
                  key={value}
                  value={value}
                >
                  <Icon aria-hidden />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <span
              id="assistant-dock"
              aria-hidden
              className="ml-2 size-12 shrink-0 -translate-y-1.5"
            />
          </div>
        )
      }
    >
      {focusMode ? (
        panes.preview
      ) : desktop ? (
        <div className="bg-muted/70 flex min-h-0 flex-1 p-3 xl:p-4">
          <div className="mx-auto flex min-h-0 w-full max-w-[112rem] gap-3 xl:gap-4">
            {wide && sections}
            {layout === "compact" && (
              <SheetContent
                side="left"
                aria-describedby={undefined}
                className="gap-0 p-0 data-[side=left]:sm:max-w-xs"
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>章节导航</SheetTitle>
                </SheetHeader>
                {sections}
              </SheetContent>
            )}
            <div
              className={cn(
                writingColumns,
                "min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-3 xl:gap-4"
              )}
            >
              <section
                aria-label="简历填写区"
                className="bg-background flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden rounded-xl"
              >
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
                value === "sections" && "mx-auto w-full max-w-lg"
              )}
            >
              {value === "sections" ? sections : panes[value]}
            </TabsContent>
          ))}
        </>
      )}
    </BasicLayout>
  );
  // Keep the editor mounted when opening or resizing the assistant collapses the chapter rail.
  if (desktop) {
    return (
      <Sheet open={!wide && rail} onOpenChange={wide ? undefined : setRail}>
        {view}
      </Sheet>
    );
  }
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
