import { withDraftWrite } from "./draft-cache";
import { claimGuestDraftApiResumesClaimPost } from "@/api/resumes";
import { resumeJsonBackupSchema, type LocalResumeDocument } from "@/lib/contract/contract";
import { assertAccount, matchesClaimReceipt } from "./account-drafts";
import { getLocalDraftsSnapshot, saveLocalDraft, generateStableId } from "./local-drafts";
import { flushPendingDraft } from "./sync-draft";

const claims = new Map<string, Promise<string>>();

export function ensureRemoteDraft(docId: string, owner: string) {
  assertAccount(owner);
  const key = JSON.stringify([owner, docId]);
  const running = claims.get(key);
  if (running) return running;
  const task = claim().finally(() => claims.delete(key));
  claims.set(key, task);
  return task;

  async function claim() {
    const readDraft = () => getLocalDraftsSnapshot().find((d) => d.id === docId);
    const snapshot = readDraft();
    if (!snapshot) throw new Error("草稿已删除。");
    if (snapshot.remote_id) return snapshot.remote_id;
    if (
      !snapshot.owner_id &&
      !(await withDraftWrite(() =>
        saveLocalDraft(
          { ...snapshot, owner_id: owner, pending_sync: generateStableId("edit") },
          snapshot
        )
      ))
    )
      throw new Error("本机保存失败");
    const claimed = await claimGuestDraftApiResumesClaimPost({
      client_draft_id: snapshot.id,
      title: snapshot.title,
      template_id: snapshot.template_id,
      contract_version: snapshot.contract_version,
      content: resumeJsonBackupSchema.shape.content.parse(snapshot.content),
    });
    assertAccount(owner);
    const bound = await withDraftWrite(() => {
      assertAccount(owner);
      const latest = readDraft();
      if (!latest) throw new Error("草稿已删除。");
      if (latest.remote_id) {
        if (latest.owner_id !== owner || latest.remote_id !== claimed.resume.id)
          throw new Error("稿件绑定已更改。");
        return latest;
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
      if (!saveLocalDraft(updated, latest)) throw new Error("无法保存认领状态。");

      return updated;
    });
    if (bound.pending_sync) await flushPendingDraft(docId);
    return claimed.resume.id;
  }
}
