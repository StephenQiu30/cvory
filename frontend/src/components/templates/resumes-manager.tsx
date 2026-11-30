"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ResumePortrait } from "@/components/preview/resume-portrait";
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
import { Spinner } from "@/components/ui/spinner";
import { useRouter } from "next/navigation";
import { Copy, Download, MoreHorizontal, Pencil, Plus, Trash2, Upload } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { useOverlayFocus } from "@/hooks/use-overlay-focus";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { BasicLayout, PageHeader } from "@/components/layout/basic-layout";
import {
  Table,
  TableCaption,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  exportDraftToJson,
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  importDraftFromJson,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
import { getTemplatePreset } from "@/lib/templates/presets";

function formatUpdatedAt(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const localDrafts = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  const owner = session?.user.id;
  const [summaries, setSummaries] = useState<API.ResumeListItem[] | null>(null);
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

  const handleImportJsonFile = (file: File) =>
    run(async () => {
      const raw = await file.text();
      if (owner) assertAccount(owner);
      try {
        const imported = importDraftFromJson(raw);
        router.push(`/resume/${imported.id}`);
      } catch (error) {
        if (error instanceof SyntaxError || (error instanceof Error && error.name === "ZodError"))
          throw new Error("请选择简序 v1 的 JSON 备份文件。");
        throw error;
      }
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
    <BasicLayout onFocusCapture={rememberTrigger} currentPage="/resumes">
      <PageHeader
        title="我的简历"
        description="按岗位管理本机草稿和已同步的简历。"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => (session ? void handleLogout() : setAuthOpen(true))}
            >
              {session ? "退出登录" : "登录查看云端简历"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleImportJsonFile(file);
                  e.target.value = "";
                }
              }}
            />
            <Button asChild size="sm">
              <Link href="/">
                <Plus data-icon="inline-start" />
                新建简历
              </Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload data-icon="inline-start" />
              导入 JSON
            </Button>
          </div>
        }
      />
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
      {owner && !summaries && !listError && !drafts.length ? (
        <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
          <Spinner />
          正在读取云端简历…
        </p>
      ) : drafts.length === 0 && !listError ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{owner ? "还没有简历" : "当前设备还没有简历草稿"}</EmptyTitle>
            <EmptyDescription>先挑选一款免费模板，或导入已有 JSON 备份继续编辑。</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/">挑选免费模板</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        drafts.length > 0 && (
          <Table className="table-fixed">
            <TableCaption>共 {drafts.length} 份简历，按最近编辑时间排列</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">岗位稿名称</TableHead>
                <TableHead scope="col" className="hidden w-[15%] md:table-cell">
                  模板
                </TableHead>
                <TableHead scope="col" className="hidden w-[16%] md:table-cell">
                  保存状态
                </TableHead>
                <TableHead scope="col" className="hidden w-[19%] md:table-cell">
                  最近编辑
                </TableHead>
                <TableHead scope="col" className="w-14 text-right">
                  操作
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drafts.map((draft) => {
                const template = getTemplatePreset(draft.template_id);
                const status = draft.pending_sync
                  ? "待同步"
                  : draft.remote_id
                    ? `云端 v${draft.version}`
                    : "本机草稿";
                const updated = (
                  <time className="tabular-nums" dateTime={draft.updated_at}>
                    {formatUpdatedAt(draft.updated_at)}
                  </time>
                );
                return (
                  <TableRow key={draft.id}>
                    <TableCell className="py-2.5">
                      <Button
                        asChild
                        variant="link"
                        className="h-auto min-h-8 max-w-full justify-start px-0 text-left whitespace-normal"
                      >
                        <Link href={`/resume/${draft.remote_id ?? draft.id}`} title={draft.title}>
                          <ResumePortrait
                            src={draft.avatar}
                            layout={template.portrait}
                            variant="list"
                          />
                          <span className="line-clamp-2 [overflow-wrap:anywhere]">
                            {draft.title || "未命名简历"}
                          </span>
                        </Link>
                      </Button>
                      <div className="text-muted-foreground flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs md:hidden">
                        <span>{template.name}</span>
                        <span>{status}</span>
                        {updated}
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{template.name}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Badge variant="secondary">{status}</Badge>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{updated}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            aria-label={`更多操作：${draft.title}`}
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuGroup>
                            <DropdownMenuItem
                              onClick={() => {
                                setActionError("");
                                setRenameTarget(draft);
                                setRenameValue(draft.title);
                              }}
                            >
                              <Pencil />
                              重命名
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDuplicate(draft)}>
                              <Copy />
                              复制为新岗位稿
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleExportJson(draft)}>
                              <Download />
                              导出 JSON 备份
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                          <DropdownMenuSeparator />
                          <DropdownMenuGroup>
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => {
                                setActionError("");
                                setDeleteTarget(draft);
                              }}
                            >
                              <Trash2 />
                              删除草稿
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )
      )}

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
