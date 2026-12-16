"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  FilePenLine,
  LayoutTemplate,
  CheckCircle2,
  SquareCode,
  ListTree,
  Plus,
  SlidersHorizontal,
  Share2,
  Cloud,
  ArrowLeft,
  Ellipsis,
  Minimize2,
  Undo2,
} from "lucide-react";
import { ThemeMenu } from "@/components/layout/theme-menu";
import { EmailAuthDialog } from "@/components/auth/email-auth-dialog";
import {
  StyleSettingsSheet,
  type StyleSettingsView,
} from "@/components/editor/style-settings-sheet";
import { TypographyControls, type UpdateStyle } from "./typography-controls";
import { TiptapEditor } from "@/components/editor/tiptap-editor";
import { WritingExamplesHelper } from "@/components/editor/writing-examples-helper";
import { PaperPreview } from "@/components/preview/paper-preview";
import { LabeledInput } from "./labeled-input";
import { BasicInfoEditor } from "./basic-info-editor";
import { ExperienceDialog, newExperience, withExperience } from "./experience-dialog";
import { getSelectableSections, SectionList } from "./section-list";
import { moveById } from "./sortable-list";
import { ExperienceList } from "./experience-list";
import { ShareDialog } from "./share-dialog";
import { SectionHeading } from "./section-heading";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  FICTIONAL_SAMPLE_RESUME,
  getTemplatePreset,
  resolveEffectiveStyle,
} from "@/lib/templates/presets";
import { buildSmartCompressionLadder, type PaperPageMetrics } from "@/lib/templates/smart-one-page";
import { appendExampleHtml } from "@/lib/templates/writing-examples";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EditorLayout } from "@/components/layout/editor-layout";
import { Switch } from "@/components/ui/switch";

import { Textarea } from "@/components/ui/textarea";
import { prepareDraftAvatar } from "@/lib/storage/avatar";
import { flushPendingDraft } from "@/lib/storage/sync-draft";
import { subscribeAuthSession, getServerAuthSession } from "@/lib/auth-session";
import { assertAccount, matchesClaimReceipt } from "@/lib/storage/account-drafts";
import { VersionConflictError, getStoredAuthSession, type AuthSession } from "@/lib/request";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import {
  claimGuestDraftApiResumesClaimPost,
  getResumeDetailApiResumesResumeIdGet,
  toggleShareApiResumesResumeIdSharePatch,
} from "@/api/resumes";
import { uploadAvatarApiUploadsAvatarPost } from "@/api/uploads";
import {
  hasVisibleResumeContent,
  isDateRangeInverted,
  isRichTextOnlySection,
  type BasicsSection,
  resumeJsonBackupSchema,
  type LocalResumeDocument,
  type ResumeSection,
  type ResumeSectionItem,
  type StyleOverrides,
} from "@/lib/contract/contract";
import {
  applyMarkdownToResume,
  exportDraftToJson,
  copyDraftTitle,
  generateStableId,
  getLocalDraftsSnapshot,
  resumeToMarkdown,
  saveLocalDraft,
} from "@/lib/storage/local-drafts";

interface ResumeEditorWorkspaceProps {
  readonly openShare?: boolean;
  readonly doc: LocalResumeDocument;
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

export function ResumeEditorWorkspace({ doc, openShare = false }: ResumeEditorWorkspaceProps) {
  const docId = doc.id;
  const { rememberTrigger, restoreFocus } = useOverlayFocus();
  const authSession = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [styleView, setStyleView] = useState<StyleSettingsView>(null);
  const returnToShare = useRef(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(openShare);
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
  const [pageCount, setPageCount] = useState(1);
  const [undoCompressionOverrides, setUndoCompressionOverrides] = useState<StyleOverrides | null>(
    null
  );
  const smartSessionRef = useRef<{
    readonly ladder: readonly StyleOverrides[];
    index: number;
    readonly baseline: StyleOverrides;
  } | null>(null);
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
    () => (doc.remote_id ? "synced" : "local")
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
        setNotice("云端已有新版本。");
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
      const saved = saveLocalDraft({
        ...latest,
        version: conflictState.currentVersion,
        pending_sync: generateStableId("edit"),
      });
      if (!saved) throw new Error("本机保存失败");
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
      const saved = saveLocalDraft({
        ...local,
        pending_sync: undefined,
        ...resumeJsonBackupSchema.parse(latest),
        version: latest.version,
        share_enabled: latest.share_enabled,
        share_token: latest.share_token ?? null,
        updated_at: latest.updated_at,
      });
      if (!saved) throw new Error("本机保存失败");
      setConflictState(null);
      setCloudSyncState("synced");
      setNotice("已使用云端版本。");
    } catch {
      setNotice("获取云端版本失败，请检查网络后重试。");
    } finally {
      setIsResolvingConflict(false);
    }
  };

  const handleSaveConflictAsNewCopy = () => {
    const copyId = generateStableId("draft");
    const copyDoc: LocalResumeDocument = {
      ...doc,
      id: copyId,
      title: copyDraftTitle(doc.title, "（冲突副本）"),
      remote_id: undefined,
      owner_id: undefined,
      pending_sync: undefined,
      share_enabled: false,
      share_token: null,
      version: 1,
      updated_at: new Date().toISOString(),
    };
    if (!saveLocalDraft(copyDoc)) {
      setNotice("本机空间不足，无法保存副本。");
      return;
    }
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

  const reorderSections = (sectionId: string, targetId: string) => {
    updateSections((sections) => moveById(getSelectableSections(sections), sectionId, targetId));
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
          const res = await uploadAvatarApiUploadsAvatarPost({ file });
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
    const owner = getStoredAuthSession()?.user.id;
    if (!owner) throw new Error("请先登录。");
    const claimed = await claimGuestDraftApiResumesClaimPost({
      client_draft_id: snapshot.id,
      title: snapshot.title,
      template_id: snapshot.template_id,
      contract_version: snapshot.contract_version,
      content: resumeJsonBackupSchema.shape.content.parse(snapshot.content),
    });
    assertAccount(owner);
    const latest = readDraft();
    if (!latest) throw new Error("草稿已删除。");
    if (latest.remote_id) {
      if (latest.owner_id !== owner || latest.remote_id !== claimed.resume.id)
        throw new Error("稿件绑定已更改。");
      if (latest.pending_sync) await flushPendingDraft(docId);
      return latest.remote_id;
    }
    const acknowledged = matchesClaimReceipt(latest, claimed.resume);
    const updated: LocalResumeDocument = {
      ...latest,
      remote_id: claimed.resume.id,
      owner_id: owner,
      pending_sync: acknowledged ? undefined : generateStableId("edit"),
      // A lost claim response confirms version 1. Later cloud edits require the usual conflict choice.
      version: claimed.already_claimed && !acknowledged ? 1 : claimed.resume.version,
      share_enabled: claimed.resume.share_enabled,
      share_token: claimed.resume.share_token,
      updated_at: acknowledged ? claimed.resume.updated_at : latest.updated_at,
    };
    if (!saveLocalDraft(updated)) throw new Error("无法保存认领状态。");
    if (updated.pending_sync) {
      try {
        await flushPendingDraft(docId);
      } catch (error) {
        if (error instanceof VersionConflictError) {
          setCloudSyncState("conflict");
          setConflictState({ currentVersion: error.currentVersion, updatedAt: error.updatedAt });
        }
        throw error;
      }
    }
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
      setNotice("已开启自动同步。");
    } catch (error) {
      setCloudSyncState("conflict");
      setNotice(
        error instanceof VersionConflictError
          ? "云端与本机均有修改，请选择保留的版本。"
          : "云端同步失败，已保留本机修改。请检查网络后重试。"
      );
    }
  };

  const handleToggleShare = async (enabled: boolean) => {
    const owner = authSession?.user.id;
    if (!owner) throw new Error("请先登录。");
    const remoteId = await ensureRemoteDraft();
    if (enabled) await flushPendingDraft(docId);
    assertAccount(owner);
    const res = await toggleShareApiResumesResumeIdSharePatch({ resume_id: remoteId }, { enabled });
    assertAccount(owner);
    const latest = readDraft();
    if (
      !latest ||
      !saveLocalDraft({ ...latest, share_enabled: res.share_enabled, share_token: res.share_token })
    ) {
      throw new Error("无法保存本机分享状态。");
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

  const shareUrl =
    doc.share_enabled && doc.share_token && typeof window !== "undefined"
      ? `${window.location.origin}/share/${doc.share_token}`
      : null;

  function moveItem(sectionId: string, itemId: string, targetId: string) {
    updateSection(sectionId, (section) => ({
      ...section,
      items: moveById(section.items, itemId, targetId),
    }));
  }
  const entrySection = doc.content.sections.find((section) => section.id === entry?.sectionId);
  const visibleSections = doc.content.sections.filter((sec) => sec.visible);
  const switchMode = () => {
    setMobileTab("edit");
    handleToggleMarkdownMode();
    document.getElementById("editor-fields")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  };
  const form =
    editorMode === "markdown" ? (
      <Card>
        <CardHeader>
          <CardTitle>Markdown</CardTitle>
          <CardDescription>用 # 写姓名，## 写章节，### 写经历标题。</CardDescription>
          <CardAction>
            <Button variant="outline" size="sm" onClick={switchMode}>
              切换到表单
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <Textarea
            aria-label="Markdown 简历内容"
            value={markdownDraft}
            onChange={(e) => {
              const nextMd = e.target.value;
              setMarkdownDraft(nextMd);
              persistUpdate((prev) =>
                applyMarkdownToResume(prev, nextMd, markdownBaseline.current)
              );
            }}
            className="min-h-[65dvh] font-mono text-sm"
          />
        </CardContent>
      </Card>
    ) : (
      <div className="flex min-w-0 flex-col gap-4 pb-8">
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
        {visibleSections.map((section, index) => (
          <section key={section.id} id={"section-" + section.id} className="min-w-0 scroll-mt-4">
            <Card>
              <CardHeader>
                <SectionHeading
                  section={section}
                  previous={visibleSections[index - 1]?.id}
                  next={visibleSections[index + 1]?.id}
                  expanded={!collapsedSections.has(section.id)}
                  toggle={() => toggleSectionCollapsed(section.id)}
                  move={(target) => {
                    reorderSections(section.id, target);
                    scrollToDomId("section-" + section.id);
                  }}
                  rename={(title) => updateSection(section.id, (sec) => ({ ...sec, title }))}
                  hide={() => {
                    updateSection(section.id, (sec) => ({ ...sec, visible: false }));
                    scrollToDomId(
                      "section-" +
                        (visibleSections[index + 1]?.id ??
                          visibleSections[index - 1]?.id ??
                          "basics")
                    );
                  }}
                />
              </CardHeader>
              <CardContent
                id={`section-body-${section.id}`}
                hidden={collapsedSections.has(section.id)}
                className="flex flex-col gap-4"
              >
                {isRichTextOnlySection(section.type) ? (
                  <>
                    <WritingExamplesHelper
                      sectionType={section.type}
                      onInsertHtml={(snippetHtml) =>
                        updateSection(section.id, (current) => ({
                          ...current,
                          rich_text_html: appendExampleHtml(current.rich_text_html, snippetHtml),
                        }))
                      }
                    />
                    <TiptapEditor
                      ariaLabel={section.title}
                      value={section.rich_text_html}
                      onChange={(html) =>
                        updateSection(section.id, (current) => ({
                          ...current,
                          rich_text_html: html,
                        }))
                      }
                    />
                  </>
                ) : (
                  <ExperienceList
                    section={section}
                    onMove={(from, to) => moveItem(section.id, from, to)}
                    onEdit={(id) => openExperience(section.id, id)}
                    onDelete={(item) =>
                      setPendingDelete({
                        sectionId: section.id,
                        itemId: item.id,
                        label: item.title || section.title,
                      })
                    }
                  />
                )}
                {!isRichTextOnlySection(section.type) && (
                  <Button
                    variant="outline"
                    aria-label={"添加" + section.title}
                    onClick={() => openExperience(section.id)}
                  >
                    <Plus data-icon="inline-start" />
                    添加经历
                  </Button>
                )}
              </CardContent>
            </Card>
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
  const updateStyle: UpdateStyle = (key, value) => {
    setUndoCompressionOverrides(null);
    smartSessionRef.current = null;
    persistUpdate((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        style_overrides: { ...prev.content.style_overrides, [key]: value },
      },
    }));
  };
  const paperStyle = resolveEffectiveStyle(doc.template_id, doc.content.style_overrides);

  const applyStyleOverrides = (overrides: StyleOverrides) => {
    persistUpdate((prev) => ({
      ...prev,
      content: { ...prev.content, style_overrides: overrides },
    }));
  };

  const handlePageMetricsChange = (next: PaperPageMetrics) => {
    setPageCount(next.pageCount);
    const session = smartSessionRef.current;
    if (!session) return;
    if (next.pageCount <= 1) {
      setUndoCompressionOverrides(session.baseline);
      smartSessionRef.current = null;
      setNotice("已智能调整为一页排版，可点击「撤销一页」恢复。");
      return;
    }
    const nextIndex = session.index + 1;
    if (nextIndex >= session.ladder.length) {
      smartSessionRef.current = null;
      setUndoCompressionOverrides(null);
      applyStyleOverrides(session.baseline);
      setNotice("内容超过单页可压缩范围，已恢复原排版，建议精简部分文字或保留多页。");
      return;
    }
    session.index = nextIndex;
    applyStyleOverrides(session.ladder[nextIndex]);
  };

  const handleSmartOnePage = () => {
    const ladder = buildSmartCompressionLadder(paperStyle, doc.content.style_overrides);
    if (ladder.length === 0) {
      setNotice("当前已是最小紧凑排版，无法继续压缩，建议精简部分文字或保留多页。");
      return;
    }
    smartSessionRef.current = {
      ladder,
      index: 0,
      baseline: doc.content.style_overrides,
    };
    setNotice(null);
    applyStyleOverrides(ladder[0]);
  };

  const handleUndoSmartOnePage = () => {
    if (!undoCompressionOverrides) return;
    const baseline = undoCompressionOverrides;
    smartSessionRef.current = null;
    setUndoCompressionOverrides(null);
    applyStyleOverrides(baseline);
    setNotice("已恢复一键压缩前的排版设置。");
  };
  const previewContent = useMemo(
    () =>
      entry
        ? {
            ...doc.content,
            sections: doc.content.sections.map((section) =>
              section.id === entry.sectionId ? withExperience(section, entry.draft) : section
            ),
          }
        : doc.content,
    [doc.content, entry]
  );
  const hasPreview = hasVisibleResumeContent(doc.content);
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
    <Button onClick={openAddSection}>
      <Plus data-icon="inline-start" />
      添加模块
    </Button>
  );
  const navigation = (compact: boolean) => (
    <nav aria-label="章节导航" className="grid w-full min-w-0 gap-3">
      <SectionList {...sectionListProps} compact={compact} />
      {compact && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="管理章节"
          title="管理章节"
          onClick={() => setSectionsOpen(true)}
        >
          <ListTree />
        </Button>
      )}
    </nav>
  );
  const manage = (
    <Button variant="ghost" size="sm" onClick={() => setSectionsOpen(true)}>
      <ListTree data-icon="inline-start" />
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
        add={addSectionButton}
        onSectionChange={setActiveSectionId}
        toolbar={{
          identity: (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/resumes" aria-label="返回我的简历" title="返回我的简历">
                  <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                  <span className="hidden lg:inline">我的简历</span>
                </Link>
              </Button>
              <Input
                aria-label="简历名称"
                maxLength={120}
                className="w-full min-w-0 lg:w-56"
                autoComplete="off"
                placeholder="简历名称"
                value={doc.title}
                onChange={(e) => persistUpdate((prev) => ({ ...prev, title: e.target.value }))}
              />
            </>
          ),
          status: (
            <span
              role="status"
              className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs"
              title={formatTime(doc.updated_at)}
            >
              {cloudSyncState === "saving" ? (
                <Spinner />
              ) : (
                cloudSyncState !== "conflict" && (
                  <CheckCircle2 aria-hidden className="hidden size-4 shrink-0 lg:block" />
                )
              )}
              <span className="truncate">
                {cloudSyncState === "saving"
                  ? "云端保存中…"
                  : cloudSyncState === "synced"
                    ? "已同步到云端"
                    : cloudSyncState === "conflict"
                      ? "待同步"
                      : "已保存到本机"}
              </span>
              <time className="hidden tabular-nums lg:inline" dateTime={doc.updated_at}>
                {formatTime(doc.updated_at)}
              </time>
            </span>
          ),
          actions: (
            <>
              <Button variant="ghost" size="sm" onClick={() => void handleClaimOrSyncCloud()}>
                <Cloud className="hidden sm:block" data-icon="inline-start" />
                {authSession ? "同步云端" : "登录同步"}
              </Button>

              <Button variant="ghost" size="sm" onClick={() => setShareDialogOpen(true)}>
                <Share2 className="hidden sm:block" data-icon="inline-start" />
                分享
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setStyleView("typography")}>
                <SlidersHorizontal className="hidden sm:block" data-icon="inline-start" />
                排版
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="更多文档操作"
                    title="更多文档操作"
                  >
                    <Ellipsis aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      className="lg:hidden"
                      onSelect={() => {
                        setMobileTab("edit");
                        handleToggleMarkdownMode();
                        window.scrollTo({ top: 0, behavior: "instant" });
                      }}
                    >
                      {editorMode === "form" ? "切换到 Markdown" : "切换到表单"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={handleExportJson}>备份 JSON</DropdownMenuItem>
                    <ThemeMenu submenu />
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ),
          download: (
            <ResumeExportButton
              size="sm"
              snapshot={{
                title: doc.title.trim().slice(0, 120) || "未命名简历",
                template_id: doc.template_id,
                contract_version: doc.contract_version,
                content: doc.content,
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
            <Card size="sm" className="shrink-0">
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="sr-only">纸面预览</h2>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`切换模板，当前为${getTemplatePreset(doc.template_id).name}`}
                      aria-haspopup="dialog"
                      onClick={() => setStyleView("template")}
                    >
                      <LayoutTemplate data-icon="inline-start" />
                      模板风格 · {getTemplatePreset(doc.template_id).name}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="hidden xl:inline-flex"
                      onClick={() => setStyleView("typography")}
                    >
                      <SlidersHorizontal data-icon="inline-start" />
                      间距
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="hidden lg:inline-flex"
                      onClick={switchMode}
                    >
                      <SquareCode data-icon="inline-start" />
                      {editorMode === "form" ? "Markdown" : "表单"}
                    </Button>
                    {hasPreview && (
                      <Badge
                        className={cn(!fullPagePreview && "max-sm:hidden")}
                        variant={pageCount > 1 ? "secondary" : "outline"}
                      >
                        共 {pageCount} 页
                      </Badge>
                    )}
                    {hasPreview && pageCount > 1 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleSmartOnePage}
                      >
                        <Minimize2 data-icon="inline-start" aria-hidden="true" />
                        智能一页
                      </Button>
                    )}
                    {hasPreview && pageCount === 1 && undoCompressionOverrides && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleUndoSmartOnePage}
                      >
                        <Undo2 data-icon="inline-start" aria-hidden="true" />
                        撤销一页
                      </Button>
                    )}
                  </div>
                  {hasPreview && (
                    <Field orientation="horizontal" className="w-auto gap-2">
                      <FieldLabel htmlFor="full-page-preview">整页预览</FieldLabel>
                      <Switch
                        id="full-page-preview"
                        checked={fullPagePreview}
                        onCheckedChange={setFullPagePreview}
                      />
                    </Field>
                  )}
                </div>
                <TypographyControls
                  compact
                  style={paperStyle}
                  overrides={doc.content.style_overrides}
                  onUpdate={updateStyle}
                />
              </CardContent>
            </Card>
            <div
              id="editor-paper"
              role="region"
              aria-label="A4 纸面"
              className="min-w-0 lg:[container-type:size] lg:min-h-0 lg:flex-1 lg:overflow-auto lg:overscroll-contain"
            >
              {hasPreview ? (
                <div
                  className={cn(
                    "mx-auto w-full max-w-[210mm] bg-white shadow-sm sm:aspect-[210/297]",
                    fullPagePreview && "lg:max-w-[min(210mm,calc(100cqh*210/297))]"
                  )}
                >
                  <PaperPreview
                    templateId={doc.template_id}
                    content={doc.content}
                    fullPage={fullPagePreview}
                    showPageBreaks
                    onPageMetricsChange={handlePageMetricsChange}
                    interactive
                    onLocateSection={handleLocateFromPaper}
                  />
                </div>
              ) : (
                <Card size="sm" aria-label="填写引导" className="mx-auto max-w-[210mm]">
                  <CardHeader>
                    <CardTitle>
                      <Badge variant="secondary">示例预览 · 不会写入简历</Badge>
                    </CardTitle>
                    <CardAction>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleLocateFromPaper("basics")}
                      >
                        <FilePenLine data-icon="inline-start" />
                        填写基本信息
                      </Button>
                    </CardAction>
                  </CardHeader>
                  <CardContent>
                    <div inert aria-hidden className="overflow-hidden rounded-md border">
                      <PaperPreview
                        templateId={doc.template_id}
                        content={{
                          ...FICTIONAL_SAMPLE_RESUME.content,
                          style_overrides: doc.content.style_overrides,
                        }}
                        linkProfiles={false}
                      />
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </>
        }
      />

      <Sheet open={sectionsOpen} onOpenChange={setSectionsOpen}>
        <SheetContent
          side="left"
          className="overflow-y-auto"
          onEscapeKeyDown={(event) => {
            if (document.activeElement?.closest('[role="dialog"]')?.querySelector("[data-sorting]"))
              event.preventDefault();
          }}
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
          <div className="min-h-0 flex-1 overflow-y-auto px-4">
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
          </div>
          <SheetFooter>
            {addSectionButton}
            <SheetClose asChild>
              <Button type="button" variant="outline">
                完成
              </Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      {entry && entrySection && (
        <ExperienceDialog
          preview={
            <PaperPreview
              templateId={doc.template_id}
              content={previewContent}
              focusItem={entry.draft.id}
              linkProfiles={false}
            />
          }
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
        content={doc.content}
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
        onOpenChange={(open) => {
          setAuthDialogOpen(open);
          if (!open) returnToShare.current = false;
        }}
        onAuthenticated={(session) => {
          if (returnToShare.current) setShareDialogOpen(true);
          else void handleClaimOrSyncCloud(session);
        }}
      />

      <Dialog open={addModuleDialogOpen} onOpenChange={setAddModuleDialogOpen}>
        <DialogContent
          aria-describedby={undefined}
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
          </DialogHeader>
          <FieldGroup>
            <LabeledInput
              label="模块名称"
              value={newModuleTitle}
              onChange={(e) => setNewModuleTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) handleAddCustomSection();
              }}
              placeholder="例如，开源贡献"
            />
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                取消
              </Button>
            </DialogClose>
            <Button
              type="button"
              disabled={!newModuleTitle.trim()}
              onClick={handleAddCustomSection}
            >
              添加
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ShareDialog
        open={shareDialogOpen}
        signedIn={!!authSession}
        shareUrl={shareUrl || ""}
        onOpenChange={setShareDialogOpen}
        onCloseAutoFocus={restoreFocus}
        onToggle={handleToggleShare}
        onLogin={() => {
          returnToShare.current = true;
          setShareDialogOpen(false);
          setAuthDialogOpen(true);
        }}
      />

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
            <DialogTitle>版本冲突</DialogTitle>
            <DialogDescription>
              另一台设备已更新此稿。使用云端版本会替换本机修改。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              disabled={isResolvingConflict}
              onClick={handleSaveConflictAsNewCopy}
            >
              另存副本
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isResolvingConflict}
              onClick={() => void handlePullLatestFromCloud()}
            >
              使用云端版本
            </Button>
            <Button
              type="button"
              disabled={isResolvingConflict}
              onClick={() => void handleOverwriteCloud()}
            >
              {isResolvingConflict && <Spinner data-icon="inline-start" />}
              {isResolvingConflict ? "处理中..." : "覆盖云端"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
