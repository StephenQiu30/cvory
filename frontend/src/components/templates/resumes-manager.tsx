"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { RESUME_TEMPLATE_PRESETS, getTemplatePreset } from "@/lib/templates/presets";
import { FilePlus2, FileUp, Files, LayoutGrid, List, FileCode2, Search } from "lucide-react";
import { MarkdownQuickCreate } from "./markdown-quick-create";
import { ResumeImportDialog } from "./resume-import-dialog";
import { UseTemplateButton } from "./use-template-button";
import { TemplateGallery } from "./template-gallery";
import { ResumeCard } from "./resume-card";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyMedia,
} from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ItemGroup } from "@/components/ui/item";
import { Badge } from "@/components/ui/badge";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { listResumesApiResumesGet } from "@/api/resumes";
import {
  getStoredAuthSession,
  subscribeAuthSession,
  getServerAuthSession,
  type AuthSession,
} from "@/lib/auth-session";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { draftStorageIssue } from "@/lib/storage/draft-cache";
import { BasicLayout } from "@/components/layout/basic-layout";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import {
  exportDraftToJson,
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
export function ResumesManager() {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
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
      node?.focus({ preventScroll: true });
    });
  }
  const [createTab, setCreateTab] = useState("templates");
  const [layout, setLayout] = useState("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [listError, setListError] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ResumeRow | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ResumeRow | null>(null);
  const [actionError, setActionError] = useState("");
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
  const visibleDrafts = normalizedQuery
    ? drafts.filter((draft) =>
        [draft.title || "未命名简历", getTemplatePreset(draft.template_id).name].some((value) =>
          value.toLowerCase().includes(normalizedQuery)
        )
      )
    : drafts;
  const loading = !!owner && !summaries && !listError && !drafts.length;
  const hasDrafts = drafts.length > 0;
  const run = async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setActionError("");
    try {
      if (owner) assertAccount(owner);
      await action();
    } catch (error) {
      setActionError(
        error instanceof VersionConflictError
          ? "另一台设备已更新这份简历，请进入编辑器处理版本冲突。"
          : error instanceof Error && !("isAxiosError" in error)
            ? error.message
            : "操作失败，请检查网络后重试。"
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const handleRenameSubmit = () =>
    run(async () => {
      const title = renameValue.trim();
      if (!renameTarget || !title) return;
      await renameRow(renameTarget, title);
      setRefresh((n) => n + 1);
      setRenameTarget(null);
    });

  const handleDuplicate = (draft: ResumeRow) =>
    run(async () => {
      const id = await duplicateRow(draft);
      router.push(`/resume/${id}`);
    });

  const handleExportJson = (draft: ResumeRow) =>
    run(async () => {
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
    run(async () => {
      if (!deleteTarget) return;
      await deleteRow(deleteTarget);
      setSummaries(
        (previous) => previous?.filter((row) => row.id !== deleteTarget.remote_id) ?? null
      );
      setRefresh((n) => n + 1);
      setDeleteTarget(null);
    });

  return (
    <BasicLayout currentPage="/resumes" accountBusy={busy}>
      {storageIssue && (
        <Alert variant="destructive">
          <AlertDescription>{storageIssue}</AlertDescription>
        </Alert>
      )}
      {listError && (
        <Alert>
          <AlertDescription>
            云端列表加载失败。{localDrafts.length > 0 && "仍可编辑本机保存的简历。"}
            <Button size="sm" variant="link" onClick={() => setRefresh((n) => n + 1)}>
              重试
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {actionError && !deleteTarget && !renameTarget && (
        <Alert variant="destructive">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}
      <div className="grid min-w-0 gap-8 md:gap-10">
        <section
          aria-labelledby="drafts-heading"
          className="flex min-w-0 flex-col gap-4 lg:min-h-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h1
                id="drafts-heading"
                tabIndex={-1}
                className="text-2xl font-semibold tracking-tight sm:text-3xl"
              >
                我的简历
              </h1>
              {hasDrafts && <Badge variant="secondary">{drafts.length} 份</Badge>}
            </div>
            {hasDrafts && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  className="hidden sm:inline-flex"
                  onClick={() => openCreation("import")}
                >
                  <FileUp data-icon="inline-start" />
                  导入简历
                </Button>
                <Button className="max-[820px]:min-h-11" onClick={() => openCreation("templates")}>
                  <FilePlus2 data-icon="inline-start" />
                  新建简历
                </Button>
              </div>
            )}
            {!hasDrafts && (
              <UseTemplateButton templateId="classic-single" prominent label="新建空白简历" />
            )}
          </div>
          {hasDrafts && (
            <div className="flex items-center justify-between gap-2">
              <InputGroup className="max-w-md">
                <InputGroupAddon align="inline-start">
                  <Search aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  aria-label="搜索我的简历"
                  placeholder="搜索稿名或模板…"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
              </InputGroup>
              <ToggleGroup
                type="single"
                value={layout}
                onValueChange={(v) => {
                  if (v) setLayout(v);
                }}
                aria-label="稿件视图"
                variant="outline"
              >
                <ToggleGroupItem value="grid" aria-label="卡片视图" title="卡片视图">
                  <LayoutGrid />
                </ToggleGroupItem>
                <ToggleGroupItem value="list" aria-label="列表视图" title="列表视图">
                  <List />
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          )}
          <div className="min-w-0">
            {loading && (
              <Skeleton role="status" aria-label="正在读取云端简历" className="h-32 w-full" />
            )}
            {!loading && !listError && !hasDrafts && (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Files />
                  </EmptyMedia>
                  <EmptyTitle>还没有简历</EmptyTitle>
                  <EmptyDescription>
                    从下方选择模板、导入文件或使用 Markdown 速写。
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
            {hasDrafts && visibleDrafts.length === 0 && (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>没有匹配的简历</EmptyTitle>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" size="sm" onClick={() => setSearchQuery("")}>
                    清除筛选
                  </Button>
                </EmptyContent>
              </Empty>
            )}
            {visibleDrafts.length > 0 && (
              <ItemGroup
                className={cn(
                  "grid min-w-0",
                  layout === "grid" ? "gap-4 md:grid-cols-2 lg:grid-cols-3" : "gap-2"
                )}
                aria-labelledby="drafts-heading"
              >
                {visibleDrafts.map((draft) => (
                  <ResumeCard
                    key={draft.id}
                    compact={layout === "list"}
                    draft={draft}
                    busy={busy}
                    onError={(message) => setActionError(message ?? "")}
                    onRename={(button) => {
                      actionOrigin.current = button;
                      setActionError("");
                      setRenameTarget(draft);
                      setRenameValue(draft.title);
                    }}
                    onDelete={(button) => {
                      actionOrigin.current = button;
                      setActionError("");
                      setDeleteTarget(draft);
                    }}
                    onDuplicate={() => void handleDuplicate(draft)}
                    onBackup={() => void handleExportJson(draft)}
                  />
                ))}
              </ItemGroup>
            )}
          </div>
        </section>
        {(!hasDrafts || creating) && (
          <section
            id="create-resume"
            tabIndex={-1}
            aria-label="创建简历"
            className="flex min-w-0 scroll-mt-20 flex-col lg:min-h-0"
          >
            <Tabs className="min-h-0 flex-1" value={createTab} onValueChange={setCreateTab}>
              <TabsList className="max-w-full shrink-0" aria-label="创建简历">
                <TabsTrigger value="templates">
                  <FilePlus2 data-icon="inline-start" className="hidden sm:block" />
                  从模板新建
                </TabsTrigger>
                <TabsTrigger value="import">
                  <FileUp data-icon="inline-start" className="hidden sm:block" />
                  导入简历
                </TabsTrigger>
                <TabsTrigger value="markdown">
                  <FileCode2 data-icon="inline-start" className="hidden sm:block" />
                  Markdown 速写
                </TabsTrigger>
              </TabsList>
              <TabsContent value="templates" className="mt-3 min-w-0">
                <TemplateGallery />
              </TabsContent>
              <TabsContent value="markdown" className="mt-3 min-w-0">
                <MarkdownQuickCreate disabled={busy} />
              </TabsContent>
              <TabsContent value="import" className="mt-4 max-w-xl min-w-0">
                <ResumeImportDialog
                  disabled={busy}
                  onCancelInline={() => setCreateTab("templates")}
                />
              </TabsContent>
            </Tabs>
          </section>
        )}
      </div>

      <Dialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setActionError("");
            setRenameTarget(null);
          }
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          onCloseAutoFocus={restoreFocus}
          className="sm:max-w-md"
        >
          <DialogHeader>
            <DialogTitle>重命名简历</DialogTitle>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="resume-rename-input">简历名称</FieldLabel>
              <Input
                id="resume-rename-input"
                maxLength={120}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    handleRenameSubmit();
                  }
                }}
                placeholder="例如，软件工程师"
              />
            </Field>
          </FieldGroup>
          {actionError && (
            <Alert variant="destructive">
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                取消
              </Button>
            </DialogClose>
            <Button
              type="button"
              disabled={busy || !renameValue.trim()}
              onClick={handleRenameSubmit}
            >
              {busy && <Spinner data-icon="inline-start" />}
              保存名称
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setActionError("");
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent onCloseAutoFocus={restoreFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除简历？</AlertDialogTitle>
            <AlertDialogDescription className="min-w-0 wrap-anywhere">
              <span className="mb-2 block max-h-[25dvh] overflow-auto">
                「{deleteTarget?.title}」
              </span>
              {deleteTarget?.remote_id
                ? "该稿将从账号及同步设备移除，已有分享链接也会失效。"
                : "删除后该草稿将从当前设备移除，且无法恢复。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {actionError && (
            <Alert variant="destructive">
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmDelete();
              }}
              variant="destructive"
              className="dark:text-foreground"
            >
              {busy && <Spinner data-icon="inline-start" />}
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </BasicLayout>
  );
}
