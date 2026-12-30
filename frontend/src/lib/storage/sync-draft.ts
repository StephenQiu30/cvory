import { withDraftWrite } from "./draft-cache";
import { resumeJsonBackupSchema } from "@/lib/contract/contract";
import { saveResumeApiResumesResumeIdPut } from "@/api/resumes";
import { getLocalDraftsSnapshot, saveLocalDraft } from "./local-drafts";

const inFlight = new Map<string, Promise<void>>();
const read = (id: string) => getLocalDraftsSnapshot().find((d) => d.id === id);

/** Serialize saves per document. Acknowledging an older edit only advances the remote version. */
export function flushPendingDraft(id: string): Promise<void> {
  const running = inFlight.get(id);
  if (running) return running;
  async function flush() {
    let draft = read(id);
    while (draft?.remote_id && draft.pending_sync) {
      const saved = await saveResumeApiResumesResumeIdPut(
        { resume_id: draft.remote_id },
        {
          title: draft.title,
          template_id: draft.template_id,
          contract_version: draft.contract_version,
          expected_version: draft.version,
          content: resumeJsonBackupSchema.shape.content.parse(draft.content),
        }
      );
      const sent = draft;
      const applied = await withDraftWrite(() => {
        const latest = read(id);
        if (!latest || latest.remote_id !== sent.remote_id || latest.version !== sent.version)
          return;
        const acknowledged = latest.pending_sync === sent.pending_sync;
        if (
          !saveLocalDraft(
            {
              ...latest,
              version: saved.version,
              pending_sync: acknowledged ? undefined : latest.pending_sync,
              updated_at: acknowledged ? saved.updated_at : latest.updated_at,
            },
            latest
          )
        )
          throw new Error("本机保存失败");
        return true;
      });
      if (!applied) return;
      draft = read(id);
    }
  }
  // Serialize cloud writes across same-origin tabs. Re-read after acquiring the lock.
  const locks = globalThis.navigator?.locks;
  const task = Promise.resolve(locks ? locks.request("cvory:sync:" + id, flush) : flush()).finally(
    () => inFlight.delete(id)
  );
  inFlight.set(id, task);
  return task;
}
