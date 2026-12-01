"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ResumeImportDialog } from "./resume-import-dialog";
import { TemplateGallery } from "./template-gallery";
import { ResumeCard } from "./resume-card";
import {
  Card,
  CardHeader,
  CardTitle,
  CardAction,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ItemGroup } from "@/components/ui/item";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { listResumesApiResumesGet } from "@/api/resumes";
import { logoutApiAuthLogoutPost } from "@/api/auth";
import { EmailAuthDialog } from "@/components/auth/email-auth-dialog";
import {
  getStoredAuthSession,
  setStoredAuthSession,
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
import { flushPendingDraft } from "@/lib/storage/sync-draft";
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
import { useOverlayFocus } from "@/hooks/use-overlay-focus";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { BasicLayout } from "@/components/layout/basic-layout";
import { Field, FieldLabel } from "@/components/ui/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
  const { rememberTrigger, restoreFocus } = useOverlayFocus();
  const router = useRouter();
  const localDrafts = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  const owner = session?.user.id;
  const [summaries, setSummaries] = useState<API.ResumeListItem[] | null>(null);
  const [createTab, setCreateTab] = useState("templates");
  const [refresh, setRefresh] = useState(0);
  const [listError, setListError] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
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

  const handleLogout = () =>
    run(async () => {
      if (!owner) return;
      for (const doc of getLocalDraftsSnapshot()) {
        if (doc.pending_sync && doc.owner_id === owner) await flushPendingDraft(doc.id);
      }
      assertAccount(owner);
      const current = getStoredAuthSession()!;
      await logoutApiAuthLogoutPost({ refresh_token: current.refresh_token });
      if (getStoredAuthSession()?.user.id === owner) setStoredAuthSession(null);
    });

  return (
    <BasicLayout
      onFocusCapture={rememberTrigger}
      currentPage="/resumes"
      accountAction={
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => (session ? void handleLogout() : setAuthOpen(true))}
        >
          {session ? "退出登录" : "登录"}
        </Button>
      }
    >
      <EmailAuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        onAuthenticated={() => setAuthOpen(false)}
        onCloseAutoFocus={restoreFocus}
      />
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
      <div className="grid gap-4 lg:h-[max(28rem,calc(100dvh-10.5rem))] lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card className="min-w-0 lg:min-h-0">
          <CardHeader>
            <CardTitle role="heading" aria-level={1} id="drafts-heading">
              我的简历
            </CardTitle>
            <CardAction className="flex items-center gap-2">
              {hasDrafts && (
                <Button asChild variant="ghost" size="sm" className="lg:hidden">
                  <a href="#create-resume" onClick={() => setCreateTab("templates")}>
                    新建简历
                  </a>
                </Button>
              )}
              <Badge variant="secondary">{drafts.length} 份</Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="lg:min-h-0 lg:overflow-y-auto">
            {loading && (
              <Skeleton role="status" aria-label="正在读取云端简历" className="h-32 w-full" />
            )}
            {!loading && !listError && !hasDrafts && (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>还没有简历</EmptyTitle>
                  <EmptyDescription>选用模板或导入已有简历。</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
            {hasDrafts && (
              <ItemGroup aria-labelledby="drafts-heading">
                {drafts.map((draft) => (
                  <ResumeCard
                    key={draft.id}
                    draft={draft}
                    busy={busy}
                    onError={(message) => setActionError(message ?? "")}
                    onRename={() => {
                      setActionError("");
                      setRenameTarget(draft);
                      setRenameValue(draft.title);
                    }}
                    onDelete={() => {
                      setActionError("");
                      setDeleteTarget(draft);
                    }}
                    onDuplicate={() => void handleDuplicate(draft)}
                    onBackup={() => void handleExportJson(draft)}
                  />
                ))}
              </ItemGroup>
            )}
          </CardContent>
        </Card>
        <Card id="create-resume" tabIndex={-1} className="min-w-0 scroll-mt-4 lg:min-h-0">
          <CardContent className="flex min-h-0 flex-1 flex-col">
            <Tabs className="min-h-0 flex-1" value={createTab} onValueChange={setCreateTab}>
              <TabsList className="shrink-0" variant="line" aria-label="创建简历">
                <TabsTrigger value="templates">从模板新建</TabsTrigger>
                <TabsTrigger value="import">导入简历</TabsTrigger>
              </TabsList>
              <TabsContent value="templates" className="lg:min-h-0 lg:overflow-y-auto">
                <TemplateGallery source="resumes" />
              </TabsContent>
              <TabsContent value="import" className="mt-5 lg:min-h-0 lg:overflow-y-auto">
                <CardDescription className="mb-4">
                  从 Word、TXT、Markdown 或 PDF 提取正文，创建一份可编辑的本机稿。
                </CardDescription>
                <ResumeImportDialog
                  disabled={busy}
                  onCancelInline={() => setCreateTab("templates")}
                />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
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
        <DialogContent onCloseAutoFocus={restoreFocus} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>重命名简历</DialogTitle>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="resume-rename-input">按投递岗位命名，方便切换多份简历</FieldLabel>
            <Input
              id="resume-rename-input"
              maxLength={120}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleRenameSubmit();
                }
              }}
              placeholder="例如：AI 应用开发工程师 · 上海"
            />
          </Field>
          {actionError && (
            <Alert variant="destructive">
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setRenameTarget(null)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={busy || !renameValue.trim()}
              onClick={handleRenameSubmit}
            >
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
            <AlertDialogTitle>确认删除「{deleteTarget?.title}」？</AlertDialogTitle>
            <AlertDialogDescription>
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
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </BasicLayout>
  );
}
