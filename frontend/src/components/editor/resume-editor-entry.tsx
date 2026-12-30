"use client";
import { withDraftWrite } from "@/lib/storage/draft-cache";
import { useSession } from "@/lib/client-state";

import { draftErrorMessage } from "@/lib/storage/draft-error";
import { EmptyState, LoadingState } from "@/components/shared/feedback";
import { BasicLayout } from "@/components/layout/basic-layout";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import axios from "axios";
import { ResumeEditorWorkspace } from "./resume-editor-workspace";
import { Button } from "@/components/ui/button";
import { getStoredAuthSession } from "@/lib/auth-session";
import { loadAccountDraft } from "@/lib/storage/account-drafts";
import {
  deleteLocalDraft,
  getLocalDraftById,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";

export function ResumeEditorEntry({ id, openShare }: { id: string; openShare?: boolean }) {
  const session = useSession();
  return <DraftEntry key={id} id={id} openShare={openShare} owner={session?.user.id} />;
}

function DraftEntry({ id, owner, openShare }: { id: string; owner?: string; openShare?: boolean }) {
  const draft = useSyncExternalStore(
    subscribeLocalDrafts,
    () => getLocalDraftById(id),
    () => null
  );
  const hydrated = useSyncExternalStore(
    subscribeLocalDrafts,
    () => true,
    () => false
  );
  const remoteId = draft?.remote_id ?? (!draft && owner && /^[a-f0-9]{32}$/i.test(id) ? id : null);
  const [failure, setFailure] = useState<{
    owner: string;
    remoteId: string;
    message: string;
    version?: number;
  } | null>(null);
  const error =
    failure && failure.owner === owner && failure.remoteId === remoteId ? failure.message : "";
  const [attempt, setAttempt] = useState(0);
  const verifiedId = draft?.remote_id;
  useEffect(() => {
    if (!verifiedId || verifiedId === id || location.pathname !== `/resume/${id}`) return;
    const url = new URL(location.href);
    url.pathname = `/resume/${verifiedId}`;
    window.history.replaceState(null, "", url);
  }, [verifiedId, id]);

  useEffect(() => {
    if (!owner || !remoteId) return;
    const controller = new AbortController();
    let reading = false;
    const refresh = async () => {
      if (reading) return;
      reading = true;
      const cached = getLocalDraftById(remoteId);
      const version = cached?.version;
      try {
        await loadAccountDraft(owner, remoteId, controller.signal);
        if (!controller.signal.aborted) setFailure(null);
      } catch (error) {
        if (controller.signal.aborted || getStoredAuthSession()?.user.id !== owner) return;
        const missing =
          axios.isAxiosError(error) && [403, 404, 410].includes(error.response?.status ?? 0);
        if (
          missing &&
          cached?.remote_id === remoteId &&
          !cached.pending_sync &&
          getLocalDraftById(remoteId) === cached
        ) {
          try {
            await withDraftWrite(() => deleteLocalDraft(cached));
          } catch (cleanupError) {
            setFailure({
              owner,
              remoteId,
              version,
              message: draftErrorMessage(cleanupError, "无法更新本机缓存。"),
            });
            return;
          }
        }
        setFailure({
          owner,
          remoteId,
          version,
          message: missing
            ? "简历已删除或当前账号无权访问"
            : draftErrorMessage(error, "读取云端简历失败，请检查网络后重试"),
        });
      } finally {
        reading = false;
      }
    };
    function onVisible() {
      if (!document.hidden && !getLocalDraftById(id)?.pending_sync) void refresh();
    }
    void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [id, owner, remoteId, attempt]);

  const retry = () => setAttempt((n) => n + 1);
  if (draft)
    return (
      <ResumeEditorWorkspace
        key={draft.id}
        doc={draft}
        openShare={openShare}
        onRefresh={
          error && failure?.version === draft.version && !draft.pending_sync ? retry : undefined
        }
      />
    );
  const waiting = !hydrated || Boolean(remoteId && !error);
  return (
    <BasicLayout>
      {waiting ? (
        <LoadingState label="正在打开简历…" />
      ) : (
        <EmptyState
          title={error || "当前设备或账号未找到这份简历"}
          onRetry={
            remoteId
              ? () => {
                  setFailure(null);
                  retry();
                }
              : undefined
          }
        >
          <Button asChild size="sm" variant="secondary">
            <Link href="/resumes">返回我的简历</Link>
          </Button>
        </EmptyState>
      )}
    </BasicLayout>
  );
}
