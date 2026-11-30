"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Ellipsis,
  Code2,
  ChevronDown,
  FileJson,
  Plus,
  Trash2,
} from "lucide-react";
import { EmailAuthDialog } from "@/components/auth/email-auth-dialog";
import {
  StyleSettingsSheet,
  type StyleSettingsView,
} from "@/components/editor/style-settings-sheet";
import { TypographyControls, type UpdateStyle } from "./typography-controls";
import { TiptapEditor } from "@/components/editor/tiptap-editor";
import { PaperPreview } from "@/components/preview/paper-preview";
import { LabeledInput } from "./labeled-input";
import { BasicInfoEditor } from "./basic-info-editor";
import { ExperienceDialog, newExperience, withExperience } from "./experience-dialog";
import { getSelectableSections, SectionList } from "./section-list";
import { SectionDisclosure } from "./section-disclosure";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { getTemplatePreset, resolveEffectiveStyle } from "@/lib/templates/presets";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { FieldLabel } from "@/components/ui/field";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { EditorLayout } from "@/components/layout/editor-layout";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { prepareDraftAvatar } from "@/lib/storage/avatar";
import { flushPendingDraft } from "@/lib/storage/sync-draft";
import { VersionConflictError, getStoredAuthSession, type AuthSession } from "@/lib/request";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import {
  claimGuestDraftApiResumesClaimPost,
  getResumeDetailApiResumesResumeIdGet,
  toggleShareApiResumesResumeIdSharePatch,
} from "@/api/resumes";
import { uploadAvatarApiUploadsAvatarPost } from "@/api/uploads";
import {
  CVORY_CONTRACT_VERSION,
  createEmptyResumeContent,
  hasVisibleResumeContent,
  isDateRangeInverted,
  isRichTextOnlySection,
  stripHtmlToText,
  type BasicsSection,
  type LocalResumeDocument,
  type ResumeSection,
  type ResumeSectionItem,
} from "@/lib/contract/contract";
import {
  applyMarkdownToResume,
  exportDraftToJson,
  generateStableId,
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  resumeToMarkdown,
  saveLocalDraft,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";

interface ResumeEditorWorkspaceProps {
  readonly docId: string;
}

interface PendingDelete {
  readonly sectionId: string;
  readonly itemId?: string;
  readonly label: string;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

export function ResumeEditorWorkspace({ docId }: ResumeEditorWorkspaceProps) {
  const { rememberTrigger, restoreFocus } = useOverlayFocus();
  const allDrafts = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  const storedDoc = allDrafts.find((item) => item.id === docId) ?? null;
  const [fallbackDoc] = useState<LocalResumeDocument>(() => ({
    id: docId,
    contract_version: CVORY_CONTRACT_VERSION,
    title: "未命名简历",
    template_id: "classic-single",
    version: 1,
    content: createEmptyResumeContent(),
    updated_at: "2026-11-26T00:00:00.000Z",
  }));
  const doc = storedDoc ?? fallbackDoc;

  const [authSession, setAuthSession] = useState<AuthSession | null>(() => getStoredAuthSession());
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [styleView, setStyleView] = useState<StyleSettingsView>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [addModuleDialogOpen, setAddModuleDialogOpen] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState("");
  const [editorMode, setEditorMode] = useState<"form" | "markdown">("form");
  const [markdownDraft, setMarkdownDraft] = useState("");
  const markdownBaseline = useRef<readonly ResumeSection[]>([]);
  const [entry, setEntry] = useState<{
    sectionId: string;
    itemId?: string;
    draft: ResumeSectionItem;
    focusEnd?: boolean;
  } | null>(null);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [fullPagePreview, setFullPagePreview] = useState(false);
  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");
  const [activeSectionId, setActiveSectionId] = useState<string>("basics");
  const [collapsedSections, setCollapsedSections] = useState<ReadonlySet<string>>(new Set());
  const locationAfterSheet = useRef<string | null>(null);
  const locationAfterNaming = useRef<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const avatarRevision = useRef(0);
  useEffect(
    () => () => {
      avatarRevision.current++;
    },
    [docId]
  );
  const [cloudSyncState, setCloudSyncState] = useState<"local" | "saving" | "synced" | "conflict">(
    () => (storedDoc?.remote_id ? "synced" : "local")
  );
  const [conflictState, setConflictState] = useState<{
    readonly currentVersion: number;
    readonly updatedAt: string;
  } | null>(null);
  const [isResolvingConflict, setIsResolvingConflict] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const readDraft = () => getLocalDraftsSnapshot().find((draft) => draft.id === docId);
  const syncPending = useCallback(async () => {
    setCloudSyncState("saving");
    try {
      await flushPendingDraft(docId);
      setConflictState(null);
      setCloudSyncState("synced");
    } catch (error) {
      setCloudSyncState("conflict");
      if (error instanceof VersionConflictError) {
        setConflictState({ currentVersion: error.currentVersion, updatedAt: error.updatedAt });
        setNotice("检测到云端版本更新，请选择如何处理冲突。");
      } else setNotice("本机已保存，云端同步失败。可点击同步云端重试。");
    }
  }, [docId, setCloudSyncState, setConflictState, setNotice]);
  useEffect(() => {
    const resume = () => {
      if (authSession && getLocalDraftsSnapshot().find((d) => d.id === docId)?.pending_sync)
        void syncPending();
    };
    resume();
    window.addEventListener("online", resume);
    return () => window.removeEventListener("online", resume);
  }, [authSession, docId, syncPending]);

  const persistUpdate = (updater: (prev: LocalResumeDocument) => LocalResumeDocument) => {
    const changed = updater(readDraft() ?? doc);
    const next = {
      ...changed,
      updated_at: new Date().toISOString(),
      pending_sync: changed.remote_id ? generateStableId("edit") : undefined,
    };
    if (!saveLocalDraft(next)) {
      setNotice("本机存储空间不足，修改未保存。请备份并清理草稿后重试。");
      return false;
    }
    if (next.remote_id && authSession && !conflictState) {
      setCloudSyncState("saving");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => void syncPending(), 800);
    }
    return true;
  };

  const handleOverwriteCloud = async () => {
    if (!doc.remote_id || !conflictState || isResolvingConflict) {
      return;
    }
    setIsResolvingConflict(true);
    try {
      const latest = readDraft() ?? doc;
      saveLocalDraft({
        ...latest,
        version: conflictState.currentVersion,
        pending_sync: generateStableId("edit"),
      });
      await flushPendingDraft(docId);
      setConflictState(null);
      setCloudSyncState("synced");
      setNotice("已使用本地内容覆盖云端最新版本。");
    } catch (error) {
      if (error instanceof VersionConflictError) {
        setConflictState({
          currentVersion: error.currentVersion,
          updatedAt: error.updatedAt,
        });
      }
      setNotice("覆盖云端失败，请稍后重试。");
    } finally {
      setIsResolvingConflict(false);
    }
  };

  const handlePullLatestFromCloud = async () => {
    if (!doc.remote_id || isResolvingConflict) {
      return;
    }
    const requested = readDraft() ?? doc;
    setIsResolvingConflict(true);
    try {
      const latest = await getResumeDetailApiResumesResumeIdGet({ resume_id: doc.remote_id });
      const local = readDraft();
      if (
        !local ||
        local.pending_sync !== requested.pending_sync ||
        local.updated_at !== requested.updated_at
      ) {
        setNotice("读取云端期间本机稿已有变化，已保留最新编辑。");
        return;
      }
      saveLocalDraft({
        ...local,
        pending_sync: undefined,
        title: latest.title,
        template_id: latest.template_id as LocalResumeDocument["template_id"],
        contract_version: latest.contract_version as 1,
        version: latest.version,
        share_enabled: latest.share_enabled,
        share_token: latest.share_token ?? null,
        updated_at: latest.updated_at,
        content: latest.content as unknown as LocalResumeDocument["content"],
      });
      setConflictState(null);
      setCloudSyncState("synced");
      setNotice("已拉取云端最新版本到本地。");
    } catch {
      setNotice("拉取云端最新版失败，请检查网络后重试。");
    } finally {
      setIsResolvingConflict(false);
    }
  };

  const handleSaveConflictAsNewCopy = () => {
    const copyId = generateStableId("draft");
    const copyDoc: LocalResumeDocument = {
      ...doc,
      id: copyId,
      title: `${doc.title}（冲突副本）`,
      remote_id: undefined,
      pending_sync: undefined,
      share_enabled: false,
      share_token: null,
      version: 1,
      updated_at: new Date().toISOString(),
    };
    saveLocalDraft(copyDoc);
    setConflictState(null);
    setNotice("已将本地修改另存为独立副本，可在「我的简历」中查看或认领。");
  };

  const updateBasics = (patch: Partial<BasicsSection>) => {
    persistUpdate((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        basics: { ...prev.content.basics, ...patch },
      },
    }));
  };

  const updateSections = (
    apply: (sections: readonly ResumeSection[]) => readonly ResumeSection[]
  ) => {
    persistUpdate((prev) => {
      const next = {
        ...prev,
        content: { ...prev.content, sections: apply(prev.content.sections) },
      };
      if (editorMode === "markdown") {
        markdownBaseline.current = next.content.sections;
        setMarkdownDraft(resumeToMarkdown(next));
      }
      return next;
    });
  };

  const updateSection = (sectionId: string, updater: (sec: ResumeSection) => ResumeSection) => {
    updateSections((existing) => {
      const sections = existing.some((sec) => sec.id === sectionId)
        ? existing
        : getSelectableSections(existing);
      return sections.map((sec) => (sec.id === sectionId ? updater(sec) : sec));
    });
  };

  const reorderSections = (sectionId: string, direction: -1 | 1) => {
    updateSections((existing) => {
      const sections = [...getSelectableSections(existing)];
      const from = sections.findIndex((section) => section.id === sectionId);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= sections.length) return existing;
      const [moved] = sections.splice(from, 1);
      sections.splice(to, 0, moved);
      return sections;
    });
  };

  const handleAddCustomSection = () => {
    const title = newModuleTitle.trim();
    if (!title) return;
    const newSec: ResumeSection = {
      id: generateStableId("sec-custom"),
      type: "custom",
      title,
      visible: true,
      items: [],
      rich_text_html: "",
    };
    updateSections((sections) => [...sections, newSec]);
    setNewModuleTitle("");
    locationAfterNaming.current = newSec.id;
    setAddModuleDialogOpen(false);
  };

  const toggleSectionCollapsed = (sectionId: string) => {
    setCollapsedSections((current) => {
      const next = new Set(current);
      if (!next.delete(sectionId)) next.add(sectionId);
      return next;
    });
  };

  const scrollToDomId = (domId: string) => {
    window.requestAnimationFrame(() => {
      const el = document.getElementById(domId);
      if (el) {
        el.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
          block: el.tagName === "SECTION" ? "start" : "center",
        });
        const focusable = el.matches("input, textarea, button")
          ? el
          : el.querySelector<HTMLElement>("input, textarea, [contenteditable='true'], button");
        focusable?.focus({ preventScroll: true });
      }
    });
  };

  const openExperience = (sectionId: string, itemId?: string, focusEnd = false) => {
    const item = doc.content.sections
      .find((sec) => sec.id === sectionId)
      ?.items.find((it) => it.id === itemId);
    setEntry({ sectionId, itemId, focusEnd, draft: item ?? newExperience() });
  };

  const handleLocateFromPaper = (sectionId: string, itemId?: string, focusEnd = false) => {
    setEditorMode("form");
    setActiveSectionId(sectionId);
    setMobileTab("edit");
    setCollapsedSections((current) => {
      if (!current.has(sectionId)) return current;
      const next = new Set(current);
      next.delete(sectionId);
      return next;
    });
    if (itemId) {
      openExperience(sectionId, itemId, focusEnd);
      return;
    }
    scrollToDomId(sectionId === "basics" ? "basics-name" : `section-${sectionId}`);
  };

  const handleToggleMarkdownMode = () => {
    if (!doc) {
      return;
    }
    if (editorMode === "form") {
      markdownBaseline.current = doc.content.sections;
      setMarkdownDraft(resumeToMarkdown(doc));
      setEditorMode("markdown");
    } else {
      setEditorMode("form");
    }
  };

  const removeAvatar = () => {
    avatarRevision.current++;
    setIsUploadingAvatar(false);
    updateBasics({ avatar_url: "" });
  };

  const handleAvatarUpload = async (file: File) => {
    const revision = ++avatarRevision.current;
    const initialDraft = readDraft();
    const initialPhoto = initialDraft?.content.basics.avatar_url ?? "";
    setIsUploadingAvatar(true);
    try {
      const photo = await prepareDraftAvatar(file);
      const latest = readDraft();
      if (
        avatarRevision.current !== revision ||
        (initialDraft && !latest) ||
        (latest?.content.basics.avatar_url ?? "") !== initialPhoto
      )
        return;
      const stored = persistUpdate((prev) => ({
        ...prev,
        content: { ...prev.content, basics: { ...prev.content.basics, avatar_url: photo } },
      }));
      if (!stored) return;
      setNotice(null);
      if (authSession) {
        try {
          const res = await uploadAvatarApiUploadsAvatarPost({ file: file as unknown as string });
          const hostedImage = new Image();
          hostedImage.src = res.url;
          await hostedImage.decode();
          if (
            avatarRevision.current === revision &&
            readDraft()?.content.basics.avatar_url === photo
          )
            updateBasics({ avatar_url: res.url });
        } catch {
          if (
            avatarRevision.current === revision &&
            readDraft()?.content.basics.avatar_url === photo
          )
            setNotice("头像已随简历保存，当前使用本机压缩的照片。");
        }
      }
    } catch (error) {
      if (avatarRevision.current === revision)
        setNotice(error instanceof Error ? error.message : "头像处理失败，请重新选择图片。");
    } finally {
      if (avatarRevision.current === revision) setIsUploadingAvatar(false);
    }
  };

  const ensureRemoteDraft = async () => {
    const snapshot = readDraft() ?? doc;
    if (snapshot.remote_id) return snapshot.remote_id;
    const claimed = await claimGuestDraftApiResumesClaimPost({
      client_draft_id: snapshot.id,
      title: snapshot.title,
      template_id: snapshot.template_id,
      contract_version: snapshot.contract_version,
      content: snapshot.content as unknown as API.ResumeContent,
    });
    const latest = readDraft() ?? snapshot;
    const updated: LocalResumeDocument = {
      ...latest,
      remote_id: claimed.resume.id,
      pending_sync:
        latest.updated_at !== snapshot.updated_at ? generateStableId("edit") : undefined,
      version: claimed.resume.version,
      share_enabled: claimed.resume.share_enabled,
      share_token: claimed.resume.share_token,
      updated_at:
        latest.updated_at !== snapshot.updated_at ? latest.updated_at : claimed.resume.updated_at,
    };
    saveLocalDraft(updated);
    if (updated.pending_sync) await flushPendingDraft(docId);
    return claimed.resume.id;
  };

  const handleClaimOrSyncCloud = async (sessionOverride?: AuthSession) => {
    const activeSession = sessionOverride ?? authSession;
    if (!doc || !activeSession) {
      setAuthDialogOpen(true);
      return;
    }
    if (doc.remote_id) {
      if (conflictState) return;
      if (readDraft()?.pending_sync) await syncPending();
      else await handlePullLatestFromCloud();
      return;
    }
    setCloudSyncState("saving");
    try {
      await ensureRemoteDraft();
      setCloudSyncState("synced");
      setNotice("已开启云端保存，后续编辑将自动防抖同步。");
    } catch {
      setCloudSyncState("conflict");
      setNotice("云端认领失败，请确认 FastAPI 服务可达后重试（本机内容已安全保留）。");
    }
  };

  const handleToggleShare = async (enabled: boolean) => {
    if (!doc) {
      return;
    }
    if (!authSession) {
      setShareDialogOpen(false);
      setAuthDialogOpen(true);
      return;
    }
    try {
      const remoteId = await ensureRemoteDraft();
      if (enabled) await flushPendingDraft(docId);
      const res = await toggleShareApiResumesResumeIdSharePatch(
        { resume_id: remoteId },
        { enabled }
      );
      const updated: LocalResumeDocument = {
        ...(readDraft() ?? doc),
        remote_id: remoteId,
        share_enabled: res.share_enabled,
        share_token: res.share_token,
      };
      saveLocalDraft(updated);
    } catch {
      setNotice("更新分享状态失败，请确认后端服务已启动。");
    }
  };

  const validateExport = () => {
    if (!doc) {
      return false;
    }
    if (!hasVisibleResumeContent(doc.content)) {
      setNotice("请至少填写一项可见内容后再导出。");
      handleLocateFromPaper("basics");
      return false;
    }
    for (const sec of doc.content.sections) {
      if (!sec.visible) {
        continue;
      }
      for (const item of sec.items) {
        if (isDateRangeInverted(item.start_month, item.end_month, item.is_current)) {
          setNotice("检测到起止月份倒序，已定位到对应日期字段。");
          handleLocateFromPaper(sec.id, item.id, true);
          return false;
        }
      }
    }

    return true;
  };

  const handleExportJson = () => {
    if (!doc) {
      return;
    }
    const blob = new Blob([exportDraftToJson(doc)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${doc.title || "cvory-resume"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const confirmDelete = () => {
    if (!pendingDelete) {
      return;
    }
    if (pendingDelete.itemId) {
      const targetItemId = pendingDelete.itemId;
      updateSection(pendingDelete.sectionId, (sec) => ({
        ...sec,
        items: sec.items.filter((it) => it.id !== targetItemId),
      }));
    } else {
      const targetSectionId = pendingDelete.sectionId;
      updateSections((sections) => sections.filter((sec) => sec.id !== targetSectionId));
    }
    setPendingDelete(null);
  };

  if (!doc) {
    return (
      <div className="bg-background text-muted-foreground flex min-h-screen items-center justify-center gap-2 text-sm">
        <Spinner /> 正在加载简历工作台…
      </div>
    );
  }

  const shareUrl =
    doc.share_enabled && doc.share_token && typeof window !== "undefined"
      ? `${window.location.origin}/share/${doc.share_token}`
      : null;

  function moveItem(sectionId: string, index: number, direction: -1 | 1) {
    updateSection(sectionId, (current) => {
      const items = [...current.items];
      const target = index + direction;
      if (target < 0 || target >= items.length) return current;
      [items[index], items[target]] = [items[target], items[index]];
      return { ...current, items };
    });
  }
  const entrySection = doc.content.sections.find((section) => section.id === entry?.sectionId);
  const form =
    editorMode === "markdown" ? (
      <div className="space-y-3 pb-20">
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-sm">
            Markdown 编辑模式（`# 姓名`、`## 模块名`、`### 标题 | 副标题 | 起止时间`）
          </p>
          <Button type="button" variant="secondary" size="sm" onClick={handleToggleMarkdownMode}>
            返回表单模式
          </Button>
        </div>
        <Textarea
          aria-label="Markdown 简历内容"
          value={markdownDraft}
          onChange={(e) => {
            const nextMd = e.target.value;
            setMarkdownDraft(nextMd);
            persistUpdate((prev) => applyMarkdownToResume(prev, nextMd, markdownBaseline.current));
          }}
          className="min-h-[32rem]"
        />
      </div>
    ) : (
      <div className="space-y-8 pb-20">
        <BasicInfoEditor
          portrait={getTemplatePreset(doc.template_id).portrait}
          basics={doc.content.basics}
          onUpdate={updateBasics}
          onUpload={handleAvatarUpload}
          onRemoveAvatar={removeAvatar}
          uploading={isUploadingAvatar}
          expanded={!collapsedSections.has("basics")}
          onToggle={() => toggleSectionCollapsed("basics")}
        />

        {/* 全部启用中的预设与自定义模块 */}
        {doc.content.sections
          .filter((sec) => sec.visible)
          .map((section) => (
            <section
              key={section.id}
              id={`section-${section.id}`}
              className="scroll-mt-[calc(var(--editor-sticky-height)+1rem)] space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-semibold">{section.title}</h2>
                <div className="flex items-center gap-1">
                  {!collapsedSections.has(section.id) && !isRichTextOnlySection(section.type) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`添加${section.title}`}
                      onClick={() => openExperience(section.id)}
                    >
                      <Plus data-icon="inline-start" />
                      添加经历
                    </Button>
                  )}
                  <SectionDisclosure
                    title={section.title}
                    expanded={!collapsedSections.has(section.id)}
                    controls={`section-body-${section.id}`}
                    onToggle={() => toggleSectionCollapsed(section.id)}
                  />
                </div>
              </div>
              <div
                id={`section-body-${section.id}`}
                hidden={collapsedSections.has(section.id)}
                className="space-y-4"
              >
                {isRichTextOnlySection(section.type) ? (
                  <TiptapEditor
                    ariaLabel={section.title}
                    value={section.rich_text_html}
                    onChange={(html) =>
                      updateSection(section.id, (current) => ({ ...current, rich_text_html: html }))
                    }
                  />
                ) : (
                  section.items.map((item, idx) => (
                    <article key={item.id} id={`item-${item.id}`} className="grid gap-1">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <h3 className="min-w-0 font-medium break-words">
                          {item.title || section.title}
                        </h3>
                        <div className="flex items-center">
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`编辑${item.title || section.title}`}
                            onClick={() => openExperience(section.id, item.id)}
                          >
                            编辑
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`更多条目操作：${item.title || section.title}`}
                              >
                                <Ellipsis />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuGroup>
                                <DropdownMenuItem
                                  disabled={idx === 0}
                                  onSelect={() => moveItem(section.id, idx, -1)}
                                >
                                  <ArrowUp />
                                  上移
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={idx === section.items.length - 1}
                                  onSelect={() => moveItem(section.id, idx, 1)}
                                >
                                  <ArrowDown />
                                  下移
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  variant="destructive"
                                  onSelect={() =>
                                    setPendingDelete({
                                      sectionId: section.id,
                                      itemId: item.id,
                                      label: item.title || section.title,
                                    })
                                  }
                                >
                                  <Trash2 />
                                  删除条目
                                </DropdownMenuItem>
                              </DropdownMenuGroup>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                      <p className="text-muted-foreground text-sm">
                        {[
                          item.subtitle,
                          [item.start_month, item.is_current ? "至今" : item.end_month]
                            .filter(Boolean)
                            .join(" – "),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {stripHtmlToText(item.content_html) && (
                        <p className="line-clamp-3 text-sm leading-relaxed">
                          {stripHtmlToText(item.content_html)}
                        </p>
                      )}
                    </article>
                  ))
                )}
              </div>
            </section>
          ))}
      </div>
    );

  const openSection = (id: string) => {
    if (sectionsOpen) {
      locationAfterSheet.current = id;
      setSectionsOpen(false);
      return;
    }
    handleLocateFromPaper(id);
  };
  const openAddSection = () => {
    setNewModuleTitle("");
    setSectionsOpen(false);
    setAddModuleDialogOpen(true);
  };
  const updateStyle: UpdateStyle = (key, value) =>
    persistUpdate((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        style_overrides: { ...prev.content.style_overrides, [key]: value },
      },
    }));
  const paperStyle = resolveEffectiveStyle(doc.template_id, doc.content.style_overrides);
  const previewContent = entry
    ? {
        ...doc.content,
        sections: doc.content.sections.map((section) =>
          section.id === entry.sectionId ? withExperience(section, entry.draft) : section
        ),
      }
    : doc.content;
  const hasPreview = hasVisibleResumeContent(previewContent);
  const sectionListProps = {
    sections: getSelectableSections(doc.content.sections),
    activeId: doc.content.sections.some((sec) => sec.id === activeSectionId && sec.visible)
      ? activeSectionId
      : "basics",
    onSelect: openSection,
    onVisibilityChange: (id: string, visible: boolean) => {
      updateSection(id, (sec) => ({ ...sec, visible }));
      if (!visible && id === activeSectionId) setActiveSectionId("basics");
    },
  };
  const addSectionButton = (
    <Button variant="secondary" size="sm" onClick={openAddSection}>
      <Plus data-icon="inline-start" /> 添加模块
    </Button>
  );
  const navigation = (
    <nav aria-label="章节导航" className="grid w-full min-w-0 gap-3">
      <p className="px-2 text-sm font-medium">模块选择</p>
      <SectionList {...sectionListProps} />
      {addSectionButton}
    </nav>
  );
  const manage = (
    <Button variant="ghost" size="sm" onClick={() => setSectionsOpen(true)}>
      管理章节
    </Button>
  );
  return (
    <>
      <EditorLayout
        onFocusCapture={rememberTrigger}
        tab={mobileTab}
        onTabChange={setMobileTab}
        manage={manage}
        toolbar={{
          identity: (
            <>
              <Button asChild variant="ghost" size="icon" className="[grid-area:back]">
                <Link href="/resumes" aria-label="返回我的简历">
                  <ArrowLeft />
                </Link>
              </Button>
              <Input
                aria-label="简历名称"
                maxLength={120}
                className="[grid-area:name]"
                value={doc.title}
                onChange={(e) => persistUpdate((prev) => ({ ...prev, title: e.target.value }))}
              />
            </>
          ),
          status: (
            <span
              role="status"
              className="text-muted-foreground truncate text-xs [grid-area:status]"
              title={formatTime(doc.updated_at)}
            >
              {cloudSyncState === "saving"
                ? "云端保存中…"
                : cloudSyncState === "synced"
                  ? "已同步到云端"
                  : cloudSyncState === "conflict"
                    ? "待同步"
                    : "已保存到本机"}
            </span>
          ),
          actions: (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="[grid-area:sync]"
                onClick={() => void handleClaimOrSyncCloud()}
              >
                {authSession ? "同步云端" : "登录同步"}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                className="[grid-area:share]"
                onClick={() => setShareDialogOpen(true)}
              >
                分享
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="[grid-area:style]"
                onClick={() => setStyleView("typography")}
              >
                排版
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="[grid-area:more]"
                    aria-label="更多文档操作"
                  >
                    <Ellipsis />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuGroup>
                    <DropdownMenuItem onSelect={handleToggleMarkdownMode}>
                      <Code2 />
                      {editorMode === "form" ? "切换到 Markdown" : "切换到表单"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={handleExportJson}>
                      <FileJson />
                      备份 JSON
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ),
          download: (
            <ResumeExportButton
              className="justify-self-end [grid-area:pdf]"
              snapshot={{
                title: doc.title.trim().slice(0, 120) || "未命名简历",
                template_id: doc.template_id,
                contract_version: doc.contract_version,
                content: doc.content as unknown as API.ResumeContent,
              }}
              beforeExport={validateExport}
              onError={setNotice}
            />
          ),
        }}
        notice={
          notice && (
            <Alert role="status">
              <AlertDescription>{notice}</AlertDescription>
              <AlertAction>
                <Button variant="ghost" size="xs" onClick={() => setNotice(null)}>
                  关闭
                </Button>
              </AlertAction>
            </Alert>
          )
        }
        navigation={navigation}
        form={form}
        preview={
          <>
            <div className="bg-background grid shrink-0 gap-3 border-b px-3 py-2 sm:px-5 xl:static xl:pb-3">
              <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-medium">纸面预览</h2>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`切换模板，当前为${getTemplatePreset(doc.template_id).name}`}
                    aria-haspopup="dialog"
                    onClick={() => setStyleView("template")}
                  >
                    {getTemplatePreset(doc.template_id).name} · A4
                    <ChevronDown data-icon="inline-end" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="hidden xl:inline-flex"
                    aria-label="间距与排版设置"
                    aria-haspopup="dialog"
                    onClick={() => setStyleView("typography")}
                  >
                    间距与排版
                  </Button>
                </div>
                {hasPreview && (
                  <Label htmlFor="full-page-preview" className="min-h-8">
                    整页预览
                    <Switch
                      id="full-page-preview"
                      checked={fullPagePreview}
                      onCheckedChange={setFullPagePreview}
                    />
                  </Label>
                )}
              </div>
              <TypographyControls
                compact
                style={paperStyle}
                overrides={doc.content.style_overrides}
                onUpdate={updateStyle}
              />
            </div>
            <div className="px-3 py-3 sm:p-5 xl:[container-type:size] xl:min-h-0 xl:flex-1 xl:overflow-auto">
              {hasPreview ? (
                <div
                  className={cn(
                    "mx-auto w-full max-w-[210mm] border bg-white",
                    fullPagePreview && "xl:max-w-[min(210mm,calc((100cqh-2px)*210/297))]"
                  )}
                >
                  <PaperPreview
                    templateId={doc.template_id}
                    content={previewContent}
                    fullPage={fullPagePreview}
                    interactive
                    onLocateSection={handleLocateFromPaper}
                  />
                </div>
              ) : (
                <div className="bg-background mx-auto max-w-[210mm] border">
                  <Empty>
                    <EmptyHeader>
                      <EmptyTitle>还没有可预览的内容</EmptyTitle>
                      <EmptyDescription>
                        填写姓名或添加一段经历后，预览会自动更新。
                      </EmptyDescription>
                    </EmptyHeader>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleLocateFromPaper("basics")}
                    >
                      填写基本信息
                    </Button>
                  </Empty>
                </div>
              )}
            </div>
          </>
        }
      />

      <Sheet open={sectionsOpen} onOpenChange={setSectionsOpen}>
        <SheetContent
          side="left"
          className="overflow-y-auto"
          onCloseAutoFocus={(event) => {
            const id = locationAfterSheet.current;
            locationAfterSheet.current = null;
            if (id) {
              event.preventDefault();
              handleLocateFromPaper(id);
            } else if (addModuleDialogOpen || pendingDelete) {
              event.preventDefault();
            } else {
              restoreFocus(event);
            }
          }}
        >
          <SheetHeader>
            <SheetTitle>管理章节</SheetTitle>
            <SheetDescription>调整章节名称、顺序和可见性。</SheetDescription>
          </SheetHeader>
          <div className="grid gap-3 px-4 pb-4">
            <SectionList
              {...sectionListProps}
              actions={{
                rename: (id, title) => updateSection(id, (section) => ({ ...section, title })),
                move: reorderSections,
                remove: (sec) => {
                  setSectionsOpen(false);
                  setPendingDelete({ sectionId: sec.id, label: sec.title });
                },
              }}
            />
            {addSectionButton}
            <Button onClick={() => setSectionsOpen(false)}>完成</Button>
          </div>
        </SheetContent>
      </Sheet>
      {entry && entrySection && (
        <ExperienceDialog
          key={entry.itemId ?? entry.sectionId}
          section={entrySection}
          editing={Boolean(entry.itemId)}
          draft={entry.draft}
          onPatch={(change) =>
            setEntry((current) =>
              current ? { ...current, draft: { ...current.draft, ...change } } : null
            )
          }
          focusEnd={entry.focusEnd}
          onClose={() => setEntry(null)}
          onCloseAutoFocus={restoreFocus}
          onSave={(value) => {
            updateSection(entrySection.id, (current) => withExperience(current, value));
            setEntry(null);
          }}
        />
      )}

      <StyleSettingsSheet
        onCloseAutoFocus={restoreFocus}
        view={styleView}
        onViewChange={setStyleView}
        templateId={doc.template_id}
        overrides={doc.content.style_overrides}
        onChangeTemplate={(templateId) =>
          persistUpdate((prev) => ({ ...prev, template_id: templateId }))
        }
        onUpdateOverride={updateStyle}
        onResetDefaults={() =>
          persistUpdate((prev) => ({
            ...prev,
            content: { ...prev.content, style_overrides: {} },
          }))
        }
      />

      <EmailAuthDialog
        onCloseAutoFocus={restoreFocus}
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        onAuthenticated={(session) => {
          setAuthSession(session);
          void handleClaimOrSyncCloud(session);
        }}
      />

      <Dialog open={addModuleDialogOpen} onOpenChange={setAddModuleDialogOpen}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            const id = locationAfterNaming.current;
            locationAfterNaming.current = null;
            if (id) {
              event.preventDefault();
              handleLocateFromPaper(id);
            } else {
              restoreFocus(event);
            }
          }}
          className="sm:max-w-md"
        >
          <DialogHeader>
            <DialogTitle>添加自定义模块</DialogTitle>
            <DialogDescription>可新增开源贡献、发表论文或志愿者经历等模块。</DialogDescription>
          </DialogHeader>
          <LabeledInput
            label="模块名称"
            value={newModuleTitle}
            onChange={(e) => setNewModuleTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) handleAddCustomSection();
            }}
            placeholder="输入模块名称"
          />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setAddModuleDialogOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={!newModuleTitle.trim()}
              onClick={handleAddCustomSection}
            >
              确认添加
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 在线只读分享 Dialog */}
      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent onCloseAutoFocus={restoreFocus} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>在线只读分享</DialogTitle>
            <DialogDescription>
              开启后任何拥有链接的人均可只读查看本简历，可随时关闭链接使其立即失效。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="share-enabled">启用只读分享链接</FieldLabel>
              <Switch
                id="share-enabled"
                checked={Boolean(doc.share_enabled)}
                onCheckedChange={(checked) => void handleToggleShare(checked)}
              />
            </div>
            {shareUrl ? (
              <div className="flex items-center gap-2">
                <Input readOnly value={shareUrl} aria-label="只读分享链接" />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(shareUrl);
                    setNotice("分享链接已复制到剪贴板。");
                  }}
                >
                  复制
                </Button>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDelete(null);
          }
        }}
      >
        <AlertDialogContent onCloseAutoFocus={restoreFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除「{pendingDelete?.label}」？</AlertDialogTitle>
            <AlertDialogDescription>删除后该内容将从当前简历移除。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} variant="destructive">
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={conflictState !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConflictState(null);
          }
        }}
      >
        <DialogContent onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle>检测到云端版本冲突（409）</DialogTitle>
            <DialogDescription>
              该简历已在另一台设备更新（云端版本 v{conflictState?.currentVersion ?? "-"}）。
              为避免静默覆盖，请选择如何处理当前本地修改：
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              disabled={isResolvingConflict}
              onClick={handleSaveConflictAsNewCopy}
            >
              另存为新副本
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isResolvingConflict}
              onClick={() => void handlePullLatestFromCloud()}
            >
              拉取云端最新版
            </Button>
            <Button
              type="button"
              disabled={isResolvingConflict}
              onClick={() => void handleOverwriteCloud()}
            >
              {isResolvingConflict ? "处理中..." : "覆盖云端"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
