"use client";
import { inDraftWrite, withDraftWrite } from "@/lib/storage/draft-cache";
import { useSession } from "@/lib/client-state";

import { draftErrorMessage } from "@/lib/storage/draft-error";
import { useToast } from "@/components/shared/notifications";
import { useCallback, useEffect, useState, useRef } from "react";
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
import { snapshotEdition } from "@/lib/storage/local-editions";
import { sameEdition } from "@/lib/storage/authoring";
import {
  resumeLimitMessage,
  resumeJsonBackupSchema,
  type LocalResumeDocument,
  type BasicsSection,
} from "@/lib/contract/contract";
import {
  copyDraftTitle,
  generateStableId,
  getLocalDraftsSnapshot,
  saveLocalDraft,
} from "@/lib/storage/local-drafts";
import { draftStorageIssue } from "@/lib/storage/draft-cache";
import { prepareDraftAvatar } from "@/lib/storage/avatar";
import { ensureRemoteDraft } from "@/lib/storage/claim-draft";
import { flushPendingDraft } from "@/lib/storage/sync-draft";

import { assertAccount } from "@/lib/storage/account-drafts";
import { VersionConflictError, getStoredAuthSession } from "@/lib/request";
import {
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
  const authSession = useSession() ?? null;
  const [authDialog, setAuthDialog] = useState({ open: false, returnToShare: false });
  const [shareDialogOpen, setShareDialogOpen] = useState(openShare);
  const toast = useToast();
  const saveToast = useToast();
  const saveIssue = buffer?.reason;
  useEffect(() => {
    if (!saveIssue) return;
    saveToast.backgroundError("修改未保存，请保留此页", "点「未保存」重试。");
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
  const [cloudSyncState, setCloudSyncState] = useState<
    "local" | "saving" | "synced" | "conflict" | "pending"
  >(() => (doc.remote_id ? "synced" : "local"));
  const [conflictState, setConflictState] = useState<{
    readonly currentVersion: number;
    readonly updatedAt: string;
  } | null>(null);
  const [resolution, setResolution] = useState<"local" | "cloud" | null>(null);
  const [isResolvingConflict, setIsResolvingConflict] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const readDraft = () => getLocalDraftsSnapshot().find((draft) => draft.id === docId);
  const syncToast = useToast();
  const syncPending = useCallback(
    async (owner: string) => {
      if (getStoredAuthSession()?.user.id !== owner) return;
      const draft = getLocalDraftsSnapshot().find((d) => d.id === docId);
      if (!draft) return;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      syncToast.dismiss();
      setCloudSyncState("saving");
      try {
        if (!draft.remote_id) await ensureRemoteDraft(docId, owner);
        await flushPendingDraft(docId);
        setConflictState(null);
        const latest = getLocalDraftsSnapshot().find((d) => d.id === docId);
        setCloudSyncState(latest?.pending_sync ? "pending" : "synced");
      } catch (error) {
        if (getStoredAuthSession()?.user.id !== owner) return;
        setCloudSyncState(error instanceof VersionConflictError ? "conflict" : "pending");
        if (error instanceof VersionConflictError) {
          setResolution(null);
          setConflictState({ currentVersion: error.currentVersion, updatedAt: error.updatedAt });
        } else
          syncToast.backgroundError(
            "已存到本机，云端同步未完成",
            resumeLimitMessage(error) ?? "点击「待同步」重试，恢复联网后也会自动重试。"
          );
      }
    },
    [docId, syncToast]
  );
  useEffect(() => {
    const resume = () => {
      const draft = getLocalDraftsSnapshot().find((d) => d.id === docId);
      const owner = authSession?.user.id;
      if (owner && draft?.pending_sync && draft.owner_id === owner) void syncPending(owner);
    };
    resume();
    function onVisibility() {
      if (document.hidden && saveTimerRef.current) resume();
    }
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [authSession, docId, syncPending]);

  const writing = useRef(0);
  const rejected = useRef<{ base: LocalResumeDocument; current: LocalResumeDocument } | null>(null);
  function write(changed: LocalResumeDocument, checkpoint?: string, retry = false) {
    // Keep input responsive while another tab owns the collection. Each queued change
    // must follow the edition the user actually saw, including preceding keystrokes.
    let base = buffer?.reason ? buffer.base : doc;
    const confirming = inDraftWrite();
    if (confirming && buffer) return false;
    const attempt = ++writing.current;
    let saved = false;
    if (!confirming) setBuffer({ base, current: changed, reason: buffer?.reason ?? "" });
    function failed(reason: string) {
      if (confirming) {
        toast.error("修改未保存", reason);
        return;
      }
      rejected.current = { base, current: changed };
      if (attempt !== writing.current) return;
      if (checkpoint) {
        setBuffer(null);
        toast.error("未能保留操作前的备份", reason);
        return;
      }
      setBuffer({ base, current: changed, reason });
      if (retry) saveToast.error("仍未保存，请保留此页", reason);
    }
    function persist() {
      // When several keystrokes queue behind a failed write, retry against the
      // last durable draft, never against an intermediate unsaved keystroke.
      if (rejected.current?.current === base) base = rejected.current.base;
      const live = readDraft();
      if (
        !live ||
        !sameEdition(base, live) ||
        (live.owner_id !== base.owner_id &&
          !(base.owner_id === undefined && live.owner_id === authSession?.user.id))
      ) {
        failed("其他页面已修改这份简历。请先复制本页修改的内容，再重新打开。");
        return;
      }
      const next = {
        ...live,
        ...(checkpoint && { previous_edition: snapshotEdition(live, checkpoint) }),
        content: changed.content,
        template_id: changed.template_id,
        title: changed.title,
        updated_at: new Date().toISOString(),
        owner_id: live.owner_id ?? authSession?.user.id,
        pending_sync: live.remote_id || authSession ? generateStableId("edit") : undefined,
      };
      if (!saveLocalDraft(next, live)) {
        failed(draftStorageIssue() ?? "请检查存储权限和剩余空间。");
        return;
      }
      saved = true;
      rejected.current = null;
      if (attempt !== writing.current) return;
      if (buffer?.reason) toast.success("修改已保存到本机");
      setBuffer(null);
      if (authSession && !conflictState) {
        setCloudSyncState("saving");
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => void syncPending(authSession.user.id), 800);
      }
    }
    if (confirming) {
      persist();
      return saved;
    }
    void withDraftWrite(persist).catch(() => failed("无法访问本机存储，请保留此页并重试。"));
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
      const latest = readDraft();
      if (
        !latest ||
        !sameEdition(latest, doc) ||
        latest.version !== doc.version ||
        !latest.pending_sync ||
        latest.remote_id !== doc.remote_id
      )
        throw new Error("本机稿已变化");
      const saved = await withDraftWrite(() =>
        saveLocalDraft(
          {
            ...latest,
            version: conflictState.currentVersion,
            pending_sync: generateStableId("edit"),
          },
          latest
        )
      );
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
      if (
        !requested.owner_id ||
        !requested.pending_sync ||
        !sameEdition(requested, doc) ||
        requested.remote_id !== doc.remote_id
      )
        throw new Error("本机稿已变化");
      assertAccount(requested.owner_id);
      const latest = await getResumeDetailApiResumesResumeIdGet({ resume_id: doc.remote_id });
      assertAccount(requested.owner_id);
      const local = readDraft();
      if (
        !local ||
        local.remote_id !== requested.remote_id ||
        !sameEdition(local, requested) ||
        local.pending_sync !== requested.pending_sync ||
        local.updated_at !== requested.updated_at
      ) {
        toast.info("本机稿有新修改", "已保留最新编辑，请重新核对云端稿。");
        return;
      }
      const saved = await withDraftWrite(() =>
        saveLocalDraft(
          {
            ...local,
            pending_sync: undefined,
            ...resumeJsonBackupSchema.parse(latest),
            version: latest.version,
            share_enabled: latest.share_enabled,
            share_token: latest.share_token ?? null,
            updated_at: latest.updated_at,
          },
          local
        )
      );
      if (!saved) throw new Error("本机保存失败");
      setConflictState(null);
      setCloudSyncState("synced");
      toast.success("已使用云端稿");
    } catch {
      toast.error("无法获取云端稿", "请检查网络后重试。");
    } finally {
      setResolution(null);
      setIsResolvingConflict(false);
    }
  };

  const handleSaveConflictAsNewCopy = async () => {
    const copyId = generateStableId("draft");
    const copyDoc: LocalResumeDocument = {
      ...doc,
      named_editions: undefined,
      previous_edition: undefined,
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
    if (!(await withDraftWrite(() => saveLocalDraft(copyDoc, undefined)))) {
      toast.error("未能保存副本", "请检查本机剩余空间。");
      return;
    }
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

  const handleToggleShare = async (enabled: boolean) => {
    const owner = authSession?.user.id;
    if (!owner) throw new Error("请先登录。");
    const remoteId = await ensureRemoteDraft(docId, owner);
    if (enabled) await flushPendingDraft(docId);
    assertAccount(owner);
    const res = await toggleShareApiResumesResumeIdSharePatch({ resume_id: remoteId }, { enabled });
    assertAccount(owner);
    const latest = readDraft();
    if (
      !latest ||
      !(await withDraftWrite(() =>
        saveLocalDraft(
          { ...latest, share_enabled: res.share_enabled, share_token: res.share_token },
          latest
        )
      ))
    ) {
      throw new Error("无法保存本机分享状态。");
    }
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
          else void syncPending(session.user.id);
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
                  : "同步冲突"}
            </DialogTitle>
            <DialogDescription>
              本机修改于 <Timestamp value={doc.updated_at} showSeconds />
              ，云端修改于{" "}
              {conflictState && <Timestamp value={conflictState.updatedAt} showSeconds />}。
              {resolution === "local"
                ? "云端稿会被本机稿替换，另一台设备的修改将丢失。"
                : resolution === "cloud"
                  ? "本机尚未同步的修改将被云端稿替换。"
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
                  使用云端稿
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
    cloudSyncState: !doc.pending_sync && doc.remote_id ? "synced" : cloudSyncState,
    retrySync: () => {
      if (authSession && !buffer) void syncPending(authSession.user.id);
    },
    toast,
    saveIssue,
    rememberTrigger,
    restoreFocus,
    dialogs,
    authSession,
    retry: () => write(doc, undefined, true),
    dismissSaveToast: saveToast.dismiss,
    unsaved: !!buffer,
    share: () => setShareDialogOpen(true),
    login: () => setAuthDialog({ open: true, returnToShare: false }),
    profile: {
      basics: doc.content.basics,
      onUpdate: updateBasics,
      onUpload: handleAvatarUpload,
      onRemoveAvatar: removeAvatar,
      uploading: isUploadingAvatar,
    },
  };
}
