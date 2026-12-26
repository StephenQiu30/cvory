"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Eye, FilePenLine, ListTree, SlidersHorizontal } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetTitle, SheetContent, SheetHeader } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const queries = ["(min-width:821px)", "(min-width:1081px)"];
function subscribe(notify: () => void) {
  const media = queries.map((s) => window.matchMedia(s));
  media.forEach((q) => q.addEventListener("change", notify));
  return () => media.forEach((q) => q.removeEventListener("change", notify));
}
function screenLayout() {
  return window.matchMedia(queries[1]).matches
    ? "wide"
    : window.matchMedia(queries[0]).matches
      ? "compact"
      : "mobile";
}
export function useEditorLayout() {
  return useSyncExternalStore(subscribe, screenLayout, () => "mobile" as const);
}

const tabs = [
  { value: "sections", label: "章节", icon: ListTree },
  { value: "edit", label: "填写", icon: FilePenLine },
  { value: "preview", label: "预览", icon: Eye },
  { value: "style", label: "排版", icon: SlidersHorizontal },
] as const;
export type EditorTab = (typeof tabs)[number]["value"];
interface LayoutProps {
  layout: ReturnType<typeof useEditorLayout>;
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
  return (
    <>
      {!focusMode && (
        <header className="flex h-14 shrink-0 items-center gap-1 px-2 min-[821px]:h-16 min-[821px]:gap-3 min-[821px]:px-4">
          <h1 className="sr-only">编辑简历</h1>
          {toolbar}
        </header>
      )}
      {notice}
      <main id="main-content" tabIndex={-1} className="flex min-h-0 flex-1 flex-col outline-none">
        {focusMode ? (
          panes.preview
        ) : desktop ? (
          <div
            className={cn(
              "grid min-h-0 flex-1",
              expanded
                ? "grid-cols-[clamp(12.5rem,15vw,16rem)_minmax(0,1fr)_clamp(22rem,27.3vw,28rem)]"
                : "grid-cols-[minmax(0,1fr)_clamp(21rem,30vw,28rem)]"
            )}
          >
            {expanded && (
              <aside aria-label="简历章节" className="flex min-h-0 min-w-0 flex-col px-3 pt-2 pb-5">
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
            {panes.preview}
            {panes.edit}
          </div>
        ) : (
          <Tabs
            value={tab}
            onValueChange={(v) => onTabChange(v as EditorTab)}
            className="min-h-0 flex-1 gap-0"
          >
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
            <div className="shrink-0 px-3 pt-1 pb-[max(.375rem,env(safe-area-inset-bottom))]">
              <TabsList aria-label="工作台视图" className="min-h-14 w-full">
                {tabs.map(({ value, label, icon: Icon }) => (
                  <TabsTrigger key={value} value={value} className="flex-col gap-0.5">
                    <Icon aria-hidden />
                    <span className="text-xs">{label}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </Tabs>
        )}
      </main>
    </>
  );
}
