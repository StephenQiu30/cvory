"use client";
import { useSession } from "@/lib/client-state";

import { PageSection } from "@/components/layout/page-section";
import { motion } from "@/components/motion/presets";
import FadeContent from "@/components/react-bits/FadeContent";
import { draftErrorMessage } from "@/lib/storage/draft-error";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PageHeader } from "@/components/layout/headings";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { LoadingState } from "@/components/shared/feedback";
import { ReloadAction, useToast } from "@/components/shared/notifications";
import { NoResults } from "@/components/shared/list-controls";
import { NameDialog } from "@/components/shared/name-dialog";
import { ResumeToolbar } from "./resume-toolbar";
import { RESUME_TEMPLATE_PRESETS, getTemplatePreset } from "@/lib/templates/presets";
import { FilePlus2, FileUp, FileCode2, X } from "lucide-react";
import { MarkdownQuickCreate } from "./markdown-quick-create";
import { ResumeImportDialog } from "./resume-import-dialog";
import { UseTemplateButton } from "./use-template-button";
import { TemplateGallery } from "./template-gallery";
import { ResumeCard } from "./resume-card";
import { ViewTabs, ViewTab } from "@/components/shared/view-switcher";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { ItemGroup } from "@/components/ui/item";
import { listResumesApiResumesGet } from "@/api/resumes";
import { getStoredAuthSession, type AuthSession } from "@/lib/auth-session";
import { VersionConflictError } from "@/lib/request";
import {
  assertAccount,
  deleteRow,
  duplicateRow,
  listRows,
  readRow,
  reconcileAccountList,
  renameRow,
  type ResumeRow,
} from "@/lib/storage/account-drafts";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { draftStorageIssue } from "@/lib/storage/draft-cache";
import { BasicLayout } from "@/components/layout/basic-layout";
import { cn } from "@/lib/utils";
import {
  exportDraftToJson,
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";

export function ResumesManager() {
  const session = useSession();
  if (session === undefined)
    return (
      <BasicLayout>
        <LoadingState label="正在读取简历" />
      </BasicLayout>
    );
  return <AccountResumes key={session?.user.id ?? "guest"} session={session} />;
}

function AccountResumes({ session }: { session: AuthSession | null }) {
  const actionOrigin = useRef<HTMLButtonElement | null>(null);
  function restoreFocus(event: Event) {
    event.preventDefault();
    const target = actionOrigin.current;
    if (target?.isConnected && !target.disabled) target.focus({ preventScroll: true });
    else document.getElementById("drafts-heading")?.focus();
  }
  const router = useRouter();
  const localDrafts = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  const storageIssue = useSyncExternalStore(subscribeLocalDrafts, draftStorageIssue, () => null);
  const owner = session?.user.id;
  const [summaries, setSummaries] = useState<API.ResumeListItem[] | null>(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    if (
      RESUME_TEMPLATE_PRESETS.some((t) => location.hash === "#" + t.id) ||
      location.hash === "#create-resume"
    ) {
      queueMicrotask(() => setCreating(true));
    }
  }, []);
  function openCreation(tab: string) {
    setCreateTab(tab);
    setCreating(true);
    requestAnimationFrame(() => {
      const node = document.getElementById("create-resume");
      node?.scrollIntoView({ block: "start" });
      node
        ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        ?.focus({ preventScroll: true });
    });
  }
  const [createTab, setCreateTab] = useState("templates");
  const newButton = useRef<HTMLButtonElement>(null);
  const [layout, setLayout] = useState("list");
  const [source, setSource] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [listError, setListError] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ResumeRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResumeRow | null>(null);
  const toast = useToast();
  useEffect(() => {
    if (storageIssue) toast.backgroundError("无法读取全部本机简历", storageIssue);
  }, [storageIssue, toast]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!owner) return;
    let request: AbortController | undefined;
    const reload = async () => {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const before = getLocalDraftsSnapshot();
      try {
        const { items } = await listResumesApiResumesGet({ signal: controller.signal });
        if (controller.signal.aborted) return;
        reconcileAccountList(owner, items, before);
        setSummaries(items);
        setListError(false);
      } catch {
        if (!controller.signal.aborted && getStoredAuthSession()?.user.id === owner)
          setListError(true);
      }
    };
    void reload();
    window.addEventListener("focus", reload);
    window.addEventListener("online", reload);
    return () => {
      request?.abort();
      window.removeEventListener("focus", reload);
      window.removeEventListener("online", reload);
    };
  }, [owner, refresh]);

  const drafts = listRows(localDrafts, summaries ?? [], owner);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasLocal = drafts.some((draft) => !draft.remote_id);
  const hasCloud = drafts.some((draft) => draft.remote_id);
  const showSources = hasLocal && hasCloud;
  const visibleDrafts = drafts.filter((draft) => {
    if (showSources && source !== "all" && source !== (draft.remote_id ? "cloud" : "local"))
      return false;
    return (
      !normalizedQuery ||
      [draft.title || "未命名简历", getTemplatePreset(draft.template_id).name].some((value) =>
        value.toLowerCase().includes(normalizedQuery)
      )
    );
  });
  const loading = !!owner && !summaries && !listError && !drafts.length;
  const hasDrafts = drafts.length > 0;
  const run = async (title: string, action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    toast.dismiss();
    try {
      if (owner) assertAccount(owner);
      await action();
    } catch (error) {
      toast.error(
        title,
        error instanceof VersionConflictError
          ? "另一台设备已更新这份简历，请进入编辑器处理版本冲突。"
          : draftErrorMessage(error, "请检查网络后重试。")
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const handleRenameSubmit = (title: string) =>
    run("未能保存名称", async () => {
      if (!renameTarget || !title) return;
      await renameRow(renameTarget, title);
      setRefresh((n) => n + 1);
      setRenameTarget(null);
    });

  const handleDuplicate = (draft: ResumeRow) =>
    run("未能复制简历", async () => {
      const id = await duplicateRow(draft);
      router.push(`/resume/${id}`);
    });

  const handleExportJson = (draft: ResumeRow) =>
    run("未能备份简历", async () => {
      const snapshot = await readRow(draft);
      if (owner) assertAccount(owner);
      const blob = new Blob([exportDraftToJson(snapshot)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${draft.title || "cvory-resume"}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

  const handleConfirmDelete = () =>
    run("未能删除简历", async () => {
      if (!deleteTarget) return;
      await deleteRow(deleteTarget);
      setSummaries(
        (previous) => previous?.filter((row) => row.id !== deleteTarget.remote_id) ?? null
      );
      setRefresh((n) => n + 1);
      setDeleteTarget(null);
    });

  return (
    <BasicLayout accountBusy={busy}>
      <PageSection aria-labelledby="drafts-heading" data-nosnippet>
        <PageHeader
          id="drafts-heading"
          title="我的简历"
          count={hasDrafts ? `${drafts.length} 份` : undefined}
        >
          {hasDrafts ? (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                className="mobile-control"
                size="lg"
                onClick={() => openCreation("import")}
              >
                <FileUp data-icon="inline-start" />
                导入简历
              </Button>
              <Button
                ref={newButton}
                className="mobile-control"
                size="lg"
                onClick={() => openCreation("templates")}
              >
                <FilePlus2 data-icon="inline-start" />
                新建简历
              </Button>
            </div>
          ) : (
            !loading && (
              <UseTemplateButton templateId="classic-single" prominent label="新建空白简历" />
            )
          )}
        </PageHeader>
        {listError && (
          <ReloadAction
            subject="云端简历"
            onRetry={() => {
              setListError(false);
              setRefresh((n) => n + 1);
            }}
          />
        )}
        {!loading && !listError && !storageIssue && !hasDrafts && (
          <FadeContent {...motion.switch} role="status" className="text-muted-foreground text-sm">
            从模板开始，或导入已有简历。
          </FadeContent>
        )}
        {((!hasDrafts && !loading) || creating) && (
          <section
            id="create-resume"
            aria-label="创建简历"
            className="bg-card flex min-h-[calc(100dvh-9rem)] min-w-0 scroll-mt-20 flex-col rounded-xl border px-3 py-4 [overflow-anchor:none] sm:p-5"
          >
            <FadeContent {...motion.feedback}>
              <Tabs className="min-h-0 flex-1" value={createTab} onValueChange={setCreateTab}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <ViewTabs className="max-w-full sm:w-fit sm:gap-4" aria-label="创建简历">
                    <ViewTab value="templates">
                      <FilePlus2 data-icon="inline-start" className="hidden sm:block" />
                      从模板新建
                    </ViewTab>
                    <ViewTab value="import">
                      <FileUp data-icon="inline-start" className="hidden sm:block" />
                      导入简历
                    </ViewTab>
                    <ViewTab value="markdown">
                      <FileCode2 data-icon="inline-start" className="hidden sm:block" />
                      Markdown 速写
                    </ViewTab>
                  </ViewTabs>
                  {hasDrafts && (
                    <div className="flex items-center gap-2">
                      <UseTemplateButton templateId="classic-single" label="新建空白简历" />
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mobile-control"
                        onClick={() => {
                          setCreating(false);
                          newButton.current?.focus();
                        }}
                      >
                        <X data-icon="inline-start" />
                        收起
                      </Button>
                    </div>
                  )}
                </div>
                <div className="mt-3 min-w-0">
                  <TabsContent value="templates">
                    <TemplateGallery />
                  </TabsContent>
                  <TabsContent value="markdown">
                    <MarkdownQuickCreate disabled={busy} />
                  </TabsContent>
                  <TabsContent value="import" className="max-w-3xl">
                    <ResumeImportDialog
                      disabled={busy}
                      onCancelInline={() => setCreateTab("templates")}
                    />
                  </TabsContent>
                </div>
              </Tabs>
            </FadeContent>
          </section>
        )}
        {hasDrafts && (
          <div className="space-y-3">
            {visibleDrafts.length !== drafts.length && (
              <span role="status" className="text-muted-foreground text-xs">
                找到 {visibleDrafts.length} 份
              </span>
            )}
            <ResumeToolbar
              showSources={showSources}
              source={source}
              layout={layout}
              searchQuery={searchQuery}
              setSource={setSource}
              setLayout={setLayout}
              setSearchQuery={setSearchQuery}
            />
          </div>
        )}
        <FadeContent {...motion.switch} replayKey={layout} className="min-w-0">
          {loading && <LoadingState label="正在读取云端简历" />}
          {hasDrafts && visibleDrafts.length === 0 && (
            <NoResults
              title="没有匹配的简历"
              onClear={() => {
                setSearchQuery("");
                setSource("all");
              }}
            />
          )}
          {hasDrafts && visibleDrafts.length > 0 && (
            <ItemGroup
              className={cn(
                "grid min-w-0",
                layout === "grid" ? "gap-4 md:grid-cols-2 lg:grid-cols-3" : "gap-3"
              )}
              aria-labelledby="drafts-heading"
            >
              {visibleDrafts.map((draft, index) => (
                <ResumeCard
                  key={draft.id}
                  compact={layout === "list"}
                  recent={index === 0 && !normalizedQuery}
                  draft={draft}
                  busy={busy}
                  onRename={(button) => {
                    actionOrigin.current = button;
                    toast.dismiss();
                    setRenameTarget(draft);
                  }}
                  onDelete={(button) => {
                    actionOrigin.current = button;
                    toast.dismiss();
                    setDeleteTarget(draft);
                  }}
                  onDuplicate={() => void handleDuplicate(draft)}
                  onBackup={() => void handleExportJson(draft)}
                />
              ))}
            </ItemGroup>
          )}
        </FadeContent>
      </PageSection>

      {renameTarget && (
        <NameDialog
          kind="resume"
          initialValue={renameTarget.title}
          busy={busy}
          onSave={handleRenameSubmit}
          onCloseAutoFocus={restoreFocus}
          onDismiss={() => {
            toast.dismiss();
            setRenameTarget(null);
          }}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="确认删除简历？"
          description={
            <>
              <span className="mb-2 block max-h-[25dvh] overflow-auto">
                「{deleteTarget.title}」
              </span>
              {deleteTarget.remote_id
                ? "该稿将从账号及同步设备移除，已有分享链接也会失效。"
                : "删除后该草稿将从当前设备移除，且无法恢复。"}
            </>
          }
          destructive
          confirmLabel="确认删除"
          busy={busy}
          onConfirm={handleConfirmDelete}
          onCloseAutoFocus={restoreFocus}
          onDismiss={() => {
            toast.dismiss();
            setDeleteTarget(null);
          }}
        />
      )}
    </BasicLayout>
  );
}
