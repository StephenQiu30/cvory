"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import axios from "axios";
import { ResumeEditorWorkspace } from "./resume-editor-workspace";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  getStoredAuthSession,
  getServerAuthSession,
  subscribeAuthSession,
} from "@/lib/auth-session";
import { loadAccountDraft, remoteIdForEditor } from "@/lib/storage/account-drafts";
import {
  deleteLocalDraft,
  getLocalDraftById,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";

export function ResumeEditorEntry({ id, openShare }: { id: string; openShare?: boolean }) {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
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
  const remoteId = draft ? draft.remote_id : owner && remoteIdForEditor(id, owner);
  const [failure, setFailure] = useState<{
    owner: string;
    remoteId: string;
    message: string;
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
    loadAccountDraft(owner, remoteId, controller.signal).catch((error: unknown) => {
      if (controller.signal.aborted || getStoredAuthSession()?.user.id !== owner) return;
      const missing =
        axios.isAxiosError(error) && [403, 404, 410].includes(error.response?.status ?? 0);
      if (missing && !getLocalDraftById(remoteId)?.pending_sync) deleteLocalDraft(remoteId);
      setFailure({
        owner,
        remoteId,
        message: missing
          ? "简历已删除或当前账号无权访问"
          : error instanceof Error && !axios.isAxiosError(error)
            ? error.message
            : "读取云端简历失败，请检查网络后重试",
      });
    });
    return () => controller.abort();
  }, [owner, remoteId, attempt]);

  if (draft) return <ResumeEditorWorkspace key={draft.id} doc={draft} openShare={openShare} />;
  const waiting = !hydrated || Boolean(remoteId && !error);
  return (
    <main id="main-content" className="grid min-h-dvh place-items-center px-4">
      <Empty>
        <EmptyHeader>
          <EmptyTitle role="status">
            {waiting ? "正在打开简历…" : error || "当前设备或账号未找到这份简历"}
          </EmptyTitle>
        </EmptyHeader>
        {!waiting && (
          <EmptyContent className="flex-row justify-center">
            <Button asChild variant="secondary">
              <Link href="/resumes">我的简历</Link>
            </Button>
            {remoteId && (
              <Button
                onClick={() => {
                  setFailure(null);
                  setAttempt((n) => n + 1);
                }}
              >
                重试
              </Button>
            )}
          </EmptyContent>
        )}
      </Empty>
    </main>
  );
}
