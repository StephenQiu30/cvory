"use client";

import { draftErrorMessage } from "@/lib/storage/draft-error";
import { useToast } from "@/components/shared/notifications";
import { useCallback, useEffect, useState, useSyncExternalStore, useRef } from "react";
import { DialogPanel } from "@/components/shared/dialogs";
import { Timestamp } from "@/components/shared/timestamp";
import { useEditionHistory } from "@/hooks/use-edition-history";
import { useOverlayFocus } from "@/hooks/use-overlay-focus";
import { AuthDialog } from "@/components/auth/auth-dialog";
import { ShareDialog } from "./share-dialog";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogHeader,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PendingButton } from "@/components/shared/pending-button";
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

export function useEditorDocument(stored: LocalResumeDocument, openShare: boolean) {
  const [buffer, setBuffer] = useState<{
    reason: string;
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
  const [authDialog, setAuthDialog] = useState({ open: false, returnToShare: false });
  const [shareDialogOpen, setShareDialogOpen] = useState(openShare);
  const toast = useToast();
  const saveToast = useToast();
  const saveIssue = buffer?.reason;
  useEffect(() => {
    if (!saveIssue) return;
    saveToast.backgroundError("修改未保存，请保留此页", "点「未保存」重试或备份。");
    return saveToast.dismiss;
  }, [saveIssue, saveToast]);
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
      } else
        toast.backgroundError("已存到本机，云端同步未完成", "请在更多操作中选择「同步云端」重试。");
    }
  }, [docId, toast]);
  useEffect(() => {
    const resume = () => {
      if (authSession && getLocalDraftsSnapshot().find((d) => d.id === docId)?.pending_sync)
        void syncPending();
    };
    resume();
    window.addEventListener("online", resume);
    return () => window.removeEventListener("online", resume);
  }, [authSession, docId, syncPending]);

  function write(changed: LocalResumeDocument, retry = false) {
    const live = readDraft();
    const base = buffer?.base ?? stored;
    function retain(current: LocalResumeDocument, reason: string) {
      setBuffer({ base, current, reason });
      if (retry) saveToast.error("仍未保存，请保留此页", reason);
      return true;
    }
    if (!live || !sameEdition(base, live) || live.owner_id !== base.owner_id) {
      return retain(changed, "其他页面已修改这份简历。请先备份本页内容，再重新打开。");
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
      return retain(next, draftStorageIssue() ?? "请检查存储权限和剩余空间。");
    }
    if (buffer) toast.success("修改已保存到本机");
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
      toast.success("已用本机内容更新云端");
    } catch (error) {
      if (error instanceof VersionConflictError) {
        setResolution(null);
        setConflictState({
          currentVersion: error.currentVersion,
          updatedAt: error.updatedAt,
        });
      }
      toast.error("未能更新云端", "请稍后重试。");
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
        toast.info("本机稿有新修改", "已保留最新编辑，请重新核对云端版本。");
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
      toast.success("已使用云端版本");
    } catch {
      toast.error("无法获取云端版本", "请检查网络后重试。");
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
      toast.error("未能保存副本", "请检查本机剩余空间。");
      return;
    }
    setConflictState(null);
    toast.success("已另存为独立副本", "可在「我的简历」中查看。");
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
      toast.dismiss();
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
            toast.info("头像已保存", "当前使用本机压缩的照片。");
        }
      }
    } catch (error) {
      if (avatarRevision.current === revision)
        toast.error("无法使用这张头像", draftErrorMessage(error, "请重新选择图片。"));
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
      setAuthDialog({ open: true, returnToShare: false });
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
      toast.success("已开启自动同步");
    } catch (error) {
      setCloudSyncState("conflict");
      if (!(error instanceof VersionConflictError)) {
        toast.error("已存到本机，云端同步未完成", "请检查网络后重试。");
      }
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
      <AuthDialog
        onCloseAutoFocus={restoreFocus}
        open={authDialog.open}
        description={
          authDialog.returnToShare
            ? "登录后返回分享设置，由你决定是否开启链接。"
            : "登录后，当前简历将自动同步到云端。"
        }
        onOpenChange={(open) => setAuthDialog((current) => ({ ...current, open }))}
        onAuthenticated={(session) => {
          if (authDialog.returnToShare) setShareDialogOpen(true);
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
          setShareDialogOpen(false);
          setAuthDialog({ open: true, returnToShare: true });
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
        <DialogPanel
          size="large"
          onCloseAutoFocus={restoreFocus}
          showCloseButton={!isResolvingConflict}
        >
          <DialogHeader>
            <DialogTitle>
              {resolution === "local"
                ? "确认覆盖云端？"
                : resolution === "cloud"
                  ? "确认替换本机稿？"
                  : "版本冲突"}
            </DialogTitle>
            <DialogDescription>
              本机修改于 <Timestamp value={doc.updated_at} showSeconds />
              ，云端修改于{" "}
              {conflictState && <Timestamp value={conflictState.updatedAt} showSeconds />}。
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
                <PendingButton
                  type="button"
                  variant="destructive"
                  busy={isResolvingConflict}
                  onClick={() =>
                    void (resolution === "local"
                      ? handleOverwriteCloud()
                      : handlePullLatestFromCloud())
                  }
                >
                  {isResolvingConflict
                    ? "处理中…"
                    : resolution === "local"
                      ? "确认覆盖云端"
                      : "确认替换本机稿"}
                </PendingButton>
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
        </DialogPanel>
      </Dialog>
    </>
  );
  return {
    doc,
    history,
    cloudSyncState,
    toast,
    saveIssue,
    rememberTrigger,
    restoreFocus,
    dialogs,
    authSession,
    retry: () => write(doc, true),
    dismissSaveToast: saveToast.dismiss,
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
