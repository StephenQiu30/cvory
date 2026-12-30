import { withDraftWrite } from "@/lib/storage/draft-cache";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useToast } from "@/components/shared/notifications";
import { listRows, reconcileAccountList } from "@/lib/storage/account-drafts";
import { getStoredAuthSession } from "@/lib/auth-session";
import { listResumesApiResumesGet } from "@/api/resumes";
import { draftStorageIssue } from "@/lib/storage/draft-cache";
import {
  getLocalDraftsServerSnapshot,
  getLocalDraftsSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";

export function useResumeList(owner?: string) {
  const toast = useToast();
  const localDrafts = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  );
  const storageIssue = useSyncExternalStore(subscribeLocalDrafts, draftStorageIssue, () => null);
  const [summaries, setSummaries] = useState<API.ResumeListItem[] | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [listError, setListError] = useState(false);
  useEffect(() => {
    if (storageIssue) toast.backgroundError("无法读取全部本机简历", storageIssue);
  }, [storageIssue, toast]);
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
        await withDraftWrite(() => {
          if (!controller.signal.aborted) reconcileAccountList(owner, items, before);
        });
        if (controller.signal.aborted) return;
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
  function reloadList() {
    setListError(false);
    setRefresh((n) => n + 1);
  }
  function removeSummary(id?: string | null) {
    setSummaries((previous) => previous?.filter((row) => row.id !== id) ?? null);
  }
  return { drafts, loading, listError, storageIssue, reloadList, removeSummary };
}
