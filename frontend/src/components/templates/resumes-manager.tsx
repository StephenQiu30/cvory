"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ResumePortrait } from "@/components/preview/resume-portrait";
import { visibleAvatarUrl } from "@/lib/contract/contract";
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
import type { LocalResumeDocument } from "@/lib/contract/contract";
import {
  deleteLocalDraft,
  duplicateLocalDraft,
  exportDraftToJson,
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  importDraftFromJson,
  renameLocalDraft,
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
  const { rememberTrigger, restoreFocus } = useOverlayFocus();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drafts = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  const [renameTarget, setRenameTarget] = useState<LocalResumeDocument | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<LocalResumeDocument | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleRenameSubmit = () => {
    if (!renameTarget) {
      return;
    }
    renameLocalDraft(renameTarget.id, renameValue);
    setRenameTarget(null);
  };

  const handleDuplicate = (draft: LocalResumeDocument) => {
    const copied = duplicateLocalDraft(draft.id);
    if (copied) {
      router.push(`/resume/${copied.id}`);
    }
  };

  const handleExportJson = (draft: LocalResumeDocument) => {
    const blob = new Blob([exportDraftToJson(draft)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${draft.title || "cvory-resume"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJsonFile = async (file: File) => {
    setImportError(null);
    try {
      const text = await file.text();
      const imported = importDraftFromJson(text);
      router.push(`/resume/${imported.id}`);
    } catch {
      setImportError("导入失败：仅支持简序现行版本（v1）的结构化 JSON 备份文件。");
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) {
      return;
    }
    deleteLocalDraft(deleteTarget.id);
    setDeleteTarget(null);
  };

  return (
    <BasicLayout onFocusCapture={rememberTrigger} currentPage="/resumes">
      <PageHeader
        title="我的简历"
        description="按岗位管理本机草稿和已同步的简历。"
        action={
          <div className="flex flex-wrap gap-2">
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
      {importError && (
        <Alert variant="destructive">
          <AlertDescription>{importError}</AlertDescription>
        </Alert>
      )}
      {drafts.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>当前设备还没有简历草稿</EmptyTitle>
            <EmptyDescription>先挑选一款免费模板，或导入已有 JSON 备份继续编辑。</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/">挑选免费模板</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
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
                      <Link href={`/resume/${draft.id}`} title={draft.title}>
                        <ResumePortrait
                          src={visibleAvatarUrl(draft.content.basics)}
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
                          aria-label={`更多操作：${draft.title}`}
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuGroup>
                          <DropdownMenuItem
                            onClick={() => {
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
                            onClick={() => setDeleteTarget(draft)}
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
      )}

      <Dialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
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
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setRenameTarget(null)}>
              取消
            </Button>
            <Button type="button" onClick={handleRenameSubmit}>
              保存名称
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent onCloseAutoFocus={restoreFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除「{deleteTarget?.title}」？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后该草稿将从当前设备移除，且无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} variant="destructive">
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </BasicLayout>
  );
}
