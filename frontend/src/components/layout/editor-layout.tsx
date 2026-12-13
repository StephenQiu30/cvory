"use client";

import {
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type FocusEventHandler,
} from "react";
import { PanelLeftClose, PanelLeftOpen, Eye, FilePenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SkipToContent } from "@/components/layout/basic-layout";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

const desktopQuery = "(min-width: 1024px)";
const wideQuery = "(min-width: 1280px)";
function subscribeDesktop(notify: () => void) {
  const queries = [window.matchMedia(desktopQuery), window.matchMedia(wideQuery)];
  queries.forEach((q) => q.addEventListener("change", notify));
  return () => queries.forEach((q) => q.removeEventListener("change", notify));
}
const readDesktop = () =>
  window.matchMedia(wideQuery).matches
    ? "wide"
    : window.matchMedia(desktopQuery).matches
      ? "compact"
      : "mobile";
const readServer = () => "mobile";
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
  readonly navigation: (compact: boolean) => ReactNode;
  readonly add: ReactNode;
  readonly onSectionChange: (id: string) => void;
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
  add,
  onSectionChange,
  manage,
  form,
  preview,
  tab,
  onTabChange,
}: EditorLayoutProps) {
  const layout = useSyncExternalStore(subscribeDesktop, readDesktop, readServer);
  const desktop = layout !== "mobile";
  const [collapsed, setCollapsed] = useState<boolean>();
  const compact = collapsed ?? layout === "compact";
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
      className="editor-workspace bg-muted/65 text-foreground flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden"
    >
      <SkipToContent />
      <header className="bg-background sticky top-0 z-20 shrink-0">
        <h1 className="sr-only">编辑简历</h1>
        <div className="document-toolbar">
          {toolbar.identity}
          {!desktop && toolbar.download}
          {toolbar.status}
          {toolbar.actions}
          {desktop && toolbar.download}
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="flex min-h-0 flex-1 flex-col">
        {notice}
        {desktop ? (
          <div
            className={cn(
              "grid min-h-0 flex-1 gap-3 p-3 2xl:gap-4 2xl:p-4",
              compact
                ? "grid-cols-[3.75rem_minmax(0,1fr)_48%]"
                : "grid-cols-[clamp(12.5rem,13vw,16rem)_minmax(0,1fr)_43%]"
            )}
          >
            <aside
              aria-label="简历章节"
              className="bg-background flex min-h-0 min-w-0 flex-col gap-3 rounded-xl p-3"
            >
              <div className="flex items-center justify-between">
                {!compact && <h2 className="pl-2 text-sm font-semibold">模块选择</h2>}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={compact ? "展开模块栏" : "收起模块栏"}
                  title={compact ? "展开模块栏" : "收起模块栏"}
                  aria-expanded={!compact}
                  aria-controls="module-navigation"
                  onClick={() => setCollapsed(!compact)}
                >
                  {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
                </Button>
              </div>
              <div
                id="module-navigation"
                className={cn(
                  "min-h-0 flex-1 overflow-y-auto overscroll-contain",
                  !compact && "-mx-3 px-3"
                )}
              >
                {navigation(compact)}
              </div>
              {!compact && (
                <div className="grid gap-1">
                  {manage}
                  {add}
                </div>
              )}
            </aside>
            <div
              id="editor-fields"
              onScroll={(event) => {
                const parent = event.currentTarget;
                const edge = parent.getBoundingClientRect().top + 85;
                const current = Array.from(parent.querySelectorAll("section[id]")).findLast(
                  (node) => node.getBoundingClientRect().top <= edge
                );
                if (current) onSectionChange(current.id.slice("section-".length));
              }}
              role="region"
              aria-label="简历填写区"
              className="min-h-0 min-w-0 overflow-y-auto overscroll-contain"
            >
              {form}
            </div>
            <aside aria-label="实时纸面预览" className="flex min-h-0 min-w-0 flex-col gap-3">
              {preview}
            </aside>
          </div>
        ) : (
          <Tabs
            className="flex-1 gap-0"
            value={tab}
            onValueChange={(value) => switchTab(value as EditorTab)}
          >
            <div className="bg-background sticky top-[var(--document-header-height)] z-10 flex min-h-12 shrink-0 items-center justify-between px-3 pb-1">
              <TabsList aria-label="工作台视图">
                <TabsTrigger value="edit">
                  <FilePenLine data-icon="inline-start" />
                  填写
                </TabsTrigger>
                <TabsTrigger value="preview">
                  <Eye data-icon="inline-start" />
                  预览
                </TabsTrigger>
              </TabsList>
              {manage}
            </div>
            <TabsContent
              value="edit"
              className="min-w-0 p-2 sm:mx-auto sm:w-full sm:max-w-3xl sm:p-4"
            >
              {form}
            </TabsContent>
            <TabsContent value="preview" className="flex min-w-0 flex-col gap-2 p-2">
              {preview}
            </TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  );
}
