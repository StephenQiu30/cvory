"use client";

import { useRef, useSyncExternalStore, type ReactNode, type FocusEventHandler } from "react";
import { SkipToContent } from "@/components/layout/basic-layout";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

const desktopQuery = "(min-width: 1280px)";
function subscribeDesktop(notify: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
const readDesktop = () => window.matchMedia(desktopQuery).matches;
const readServer = () => false;
type EditorTab = "edit" | "preview";
interface EditorLayoutProps {
  readonly onFocusCapture: FocusEventHandler<HTMLDivElement>;
  readonly toolbar: {
    identity: ReactNode;
    status: ReactNode;
    actions: ReactNode;
    download: ReactNode;
  };
  readonly notice: ReactNode;
  readonly navigation: ReactNode;
  readonly manage: ReactNode;
  readonly form: ReactNode;
  readonly preview: ReactNode;
  readonly tab: EditorTab;
  readonly onTabChange: (tab: EditorTab) => void;
}
export function EditorLayout({
  onFocusCapture,
  toolbar,
  notice,
  navigation,
  manage,
  form,
  preview,
  tab,
  onTabChange,
}: EditorLayoutProps) {
  const desktop = useSyncExternalStore(subscribeDesktop, readDesktop, readServer);
  const offsets = useRef({ edit: 0, preview: 0 });
  function switchTab(next: EditorTab) {
    if (next === tab) return;
    offsets.current[tab] = window.scrollY;
    onTabChange(next);
    requestAnimationFrame(() =>
      window.scrollTo({ top: offsets.current[next], behavior: "instant" })
    );
  }
  return (
    <div
      onFocusCapture={onFocusCapture}
      className="editor-workspace bg-background text-foreground min-h-dvh"
    >
      <SkipToContent />
      <header className="bg-background sticky top-0 z-20 border-b">
        <h1 className="sr-only">编辑简历</h1>
        <div className="document-toolbar">
          {toolbar.identity}
          {!desktop && toolbar.download}
          {toolbar.status}
          {toolbar.actions}
          {desktop && toolbar.download}
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1600px]">
        {notice}
        {desktop ? (
          <div className="grid grid-cols-[14.3056%_38.0556%_minmax(0,1fr)] items-start">
            <aside
              aria-label="简历章节"
              className="sticky top-[var(--document-header-height)] flex h-[calc(100dvh-var(--document-header-height))] flex-col items-start gap-7 overflow-y-auto border-r px-5 pt-6"
            >
              {navigation}
              {manage}
            </aside>
            <div aria-label="简历填写区" className="min-w-0 pt-6 pr-9 pl-[42px]">
              {form}
            </div>
            <aside
              aria-label="实时纸面预览"
              className="bg-muted sticky top-[var(--document-header-height)] flex h-[calc(100dvh-var(--document-header-height))] min-w-0 flex-col border-l"
            >
              {preview}
            </aside>
          </div>
        ) : (
          <Tabs
            className="gap-0"
            value={tab}
            onValueChange={(value) => switchTab(value as EditorTab)}
          >
            <div className="bg-background sticky top-[var(--document-header-height)] z-10 flex h-12 shrink-0 items-center justify-between border-b px-4">
              <TabsList aria-label="工作台视图">
                <TabsTrigger value="edit">填写</TabsTrigger>
                <TabsTrigger value="preview">预览</TabsTrigger>
              </TabsList>
              {manage}
            </div>
            <TabsContent value="edit" className="px-4 pt-3 sm:mx-auto sm:w-full sm:max-w-2xl">
              {form}
            </TabsContent>
            <TabsContent value="preview" className="bg-muted min-w-0">
              {preview}
            </TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  );
}
