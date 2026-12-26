"use client";
import { useCallback, useEffect, useState, useSyncExternalStore, useRef } from "react";
import { useEditionHistory } from "@/hooks/use-edition-history";
import { useOverlayFocus } from "@/hooks/use-overlay-focus";
import { EmailAuthDialog } from "@/components/auth/email-auth-dialog";
import { ShareDialog } from "./share-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogHeader,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { sameEdition } from "@/lib/storage/authoring";
import {
  resumeJsonBackupSchema,
  type LocalResumeDocument,
  type BasicsSection,
} from "@/lib/contract/contract";
import {
  exportDraftToJson,
  copyDraftTitle,
  generateStableId,
  getLocalDraftsSnapshot,
  saveLocalDraft,
} from "@/lib/storage/local-drafts";
import { draftStorageIssue } from "@/lib/storage/draft-cache";
import { prepareDraftAvatar } from "@/lib/storage/avatar";
import { flushPendingDraft } from "@/lib/storage/sync-draft";
import { subscribeAuthSession, getServerAuthSession } from "@/lib/auth-session";
import { assertAccount, matchesClaimReceipt } from "@/lib/storage/account-drafts";
import { VersionConflictError, getStoredAuthSession, type AuthSession } from "@/lib/request";
import {
  claimGuestDraftApiResumesClaimPost,
  getResumeDetailApiResumesResumeIdGet,
  toggleShareApiResumesResumeIdSharePatch,
} from "@/api/resumes";
import { uploadAvatarApiUploadsAvatarPost } from "@/api/uploads";
function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

export function useEditorDocument(stored: LocalResumeDocument, openShare: boolean) {
  const [buffer, setBuffer] = useState<{
    base: LocalResumeDocument;
    current: LocalResumeDocument;
  } | null>(null);
  const doc = buffer?.current ?? stored;
  const docId = doc.id;
  const { rememberTrigger, restoreFocus } = useOverlayFocus();
  const authSession = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const returnToShare = useRef(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(openShare);
  const [notice, setNotice] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const avatarRevision = useRef(0);
  const updatePhoto = useRef<(url: string) => void>(() => {});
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
  const [resolution, setResolution] = useState<"local" | "cloud" | null>(null);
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
        setResolution(null);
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

  function write(changed: LocalResumeDocument) {
    const live = readDraft();
    const base = buffer?.base ?? stored;
    if (!live || !sameEdition(base, live) || live.owner_id !== base.owner_id) {
      setNotice("其他页面已经修改了这份简历。请备份本页内容，再重新打开。");
      setBuffer({ base, current: changed });
      return true;
    }
    const next = {
      ...live,
      content: changed.content,
      template_id: changed.template_id,
      title: changed.title,
      updated_at: new Date().toISOString(),
      pending_sync: live.remote_id ? generateStableId("edit") : undefined,
    };
    if (!saveLocalDraft(next)) {
      setNotice(draftStorageIssue());
      setBuffer({ base, current: next });
      return true;
    }
    if (buffer) setNotice(null);
    setBuffer(null);
    if (next.remote_id && authSession && !conflictState) {
      setCloudSyncState("saving");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => void syncPending(), 800);
    }
    return true;
  }
  const history = useEditionHistory(doc, write);
  const persistUpdate = history.change;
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
        setResolution(null);
        setConflictState({
          currentVersion: error.currentVersion,
          updatedAt: error.updatedAt,
        });
      }
      setNotice("覆盖云端失败，请稍后重试。");
    } finally {
      setResolution(null);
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
      setResolution(null);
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

  useEffect(() => {
    updatePhoto.current = (url) => updateBasics({ avatar_url: url });
  });
  const removeAvatar = () => {
    avatarRevision.current++;
    setIsUploadingAvatar(false);
    updateBasics({ avatar_url: "" });
  };

  const handleAvatarUpload = async (file: File) => {
    const revision = ++avatarRevision.current;
    const initialDraft = readDraft();
    const initialOwner = authSession?.user.id;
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
      updatePhoto.current(photo);
      if (readDraft()?.content.basics.avatar_url !== photo) return;
      setNotice(null);
      if (authSession && initialOwner === getStoredAuthSession()?.user.id) {
        try {
          const res = await uploadAvatarApiUploadsAvatarPost({ file });
          const hostedImage = new Image();
          hostedImage.src = res.url;
          await hostedImage.decode();
          if (
            avatarRevision.current === revision &&
            readDraft()?.content.basics.avatar_url === photo
          )
            updatePhoto.current(res.url);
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
          setResolution(null);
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

  const shareUrl =
    doc.share_enabled && doc.share_token && typeof window !== "undefined"
      ? `${window.location.origin}/share/${doc.share_token}`
      : null;

  const dialogs = (
    <>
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

      <Dialog
        open={conflictState !== null}
        onOpenChange={(open) => {
          if (!open && !isResolvingConflict) {
            setResolution(null);
            setConflictState(null);
          }
        }}
      >
        <DialogContent onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle>
              {resolution === "local"
                ? "确认覆盖云端？"
                : resolution === "cloud"
                  ? "确认替换本机稿？"
                  : "版本冲突"}
            </DialogTitle>
            <DialogDescription>
              本机修改于 {formatTime(doc.updated_at)}，云端修改于{" "}
              {conflictState && formatTime(conflictState.updatedAt)}。
              {resolution === "local"
                ? "云端版本会被本机稿替换，另一台设备的修改将丢失。"
                : resolution === "cloud"
                  ? "本机尚未同步的修改将被云端版本替换。"
                  : "可以先将本机内容另存为独立副本，保留两份修改。"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            {resolution ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isResolvingConflict}
                  onClick={() => setResolution(null)}
                >
                  返回选择
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="dark:text-foreground"
                  disabled={isResolvingConflict}
                  onClick={() =>
                    void (resolution === "local"
                      ? handleOverwriteCloud()
                      : handlePullLatestFromCloud())
                  }
                >
                  {isResolvingConflict && <Spinner data-icon="inline-start" />}
                  {isResolvingConflict
                    ? "处理中…"
                    : resolution === "local"
                      ? "确认覆盖云端"
                      : "确认替换本机稿"}
                </Button>
              </>
            ) : (
              <>
                <Button type="button" onClick={handleSaveConflictAsNewCopy}>
                  另存副本
                </Button>
                <Button type="button" variant="outline" onClick={() => setResolution("cloud")}>
                  使用云端版本
                </Button>
                <Button type="button" variant="outline" onClick={() => setResolution("local")}>
                  覆盖云端
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
  const status = buffer
    ? "未保存"
    : cloudSyncState === "saving"
      ? "同步中…"
      : cloudSyncState === "conflict" || doc.pending_sync
        ? "待同步"
        : doc.remote_id
          ? "已同步到云端"
          : "已保存到本机";
  return {
    doc,
    history,
    status,
    notice,
    setNotice,
    rememberTrigger,
    restoreFocus,
    dialogs,
    authSession,
    retry: () => write(doc),
    unsaved: !!buffer,
    share: () => setShareDialogOpen(true),
    sync: () => void handleClaimOrSyncCloud(),
    backup: handleExportJson,
    profile: {
      basics: doc.content.basics,
      onUpdate: updateBasics,
      onUpload: handleAvatarUpload,
      onRemoveAvatar: removeAvatar,
      uploading: isUploadingAvatar,
    },
  };
}
