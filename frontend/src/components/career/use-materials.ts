"use client";
import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { careerDocument, createCareerCopy, editCareerCopy } from "@/api/career";
import { listResumesApiResumesGet } from "@/api/resumes";
import { useToast } from "@/components/shared/notifications";
import { assertAccount, loadAccountDraft } from "@/lib/storage/account-drafts";
import { readAllDrafts, subscribeDraftCache } from "@/lib/storage/draft-cache";
import {
  type PrivacyMarks,
  markPrivate,
  disclosureFor,
  replaceLine,
  unsupportedNumbers,
} from "@/lib/storage/career";

type SuggestedBy = "rewrite" | "tailor";
interface Revision {
  text: string;
  approval?: { by: SuggestedBy; supplement: string; version: number };
}

interface Undo {
  target: string;
  original: string;
  replacement: string;
  version: number;
}
export type Materials = ReturnType<typeof useMaterials>;

export function currentFile(
  owner: string,
  s: Pick<API.BossSelection, "resume_id" | "expected_version">
) {
  return (
    !s.resume_id ||
    !readAllDrafts().some(
      (d) =>
        d.owner_id === owner &&
        d.remote_id === s.resume_id &&
        (d.pending_sync || d.version > s.expected_version)
    )
  );
}

function hasNewerDraft(owner: string, doc: API.CareerDocument) {
  return !currentFile(owner, { resume_id: doc.resume_id, expected_version: doc.version });
}

export function useMaterials(owner: string | undefined, initialId: string, enabled: boolean) {
  const toast = useToast();
  const [documents, setDocuments] = useState<API.ResumeListItem[]>([]);
  const [document, setDocument] = useState<API.CareerDocument>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [latest, setLatest] = useState<API.CareerDocument>();
  const [privateMarks, setPrivateMarks] = useState<PrivacyMarks>(new Map());
  const [publicationRevision, setPublicationRevision] = useState(0);
  const [target, setTarget] = useState("");
  const [pasted, setPasted] = useState("");
  const [revision, setRevision] = useState<Revision>({ text: "" });
  const setEdit = useCallback((text: string) => setRevision({ text }), []);
  const [undo, setUndo] = useState<Undo>();
  const [comparison, setComparison] = useState("");
  const [action, setAction] = useState("");
  const [teamResult, setTeamResult] = useState("");
  const [approval, setApproval] = useState("unknown");
  const segments =
    document?.segments ??
    pasted
      .split("\n")
      .map((text, i) => ({ target: String(i), text, label: `第 ${i + 1} 行` }))
      .filter((row) => row.text.trim());
  const selected = segments.find((item) => item.target === target);
  const fact = selected?.text ?? "";
  const valid = !revision.approval || revision.approval.version === publicationRevision;
  const edit = valid ? revision.text : fact;
  const supplement = valid ? (revision.approval?.supplement ?? "") : "";
  function stageSuggestion(by: SuggestedBy, text: string, addition = "") {
    setRevision({ text, approval: { by, supplement: addition, version: publicationRevision } });
  }
  function clearSuggestion(by?: SuggestedBy) {
    setRevision((current) =>
      current.approval && (!by || current.approval.by === by) ? { text: fact } : current
    );
  }
  const extra = unsupportedNumbers([fact, supplement].join(" "), edit);
  const material = document?.resume_id ?? "manual";
  const { containsPrivate, needsReview, isPrivate } = disclosureFor(
    privateMarks,
    material,
    segments
  );
  const visibility = isPrivate(fact) ? "private" : approval;
  const allowed = visibility === "public";
  function setVisibility(next: string) {
    if (needsReview) return;
    setPublicationRevision((value) => value + 1);
    setPrivateMarks((previous) => markPrivate(previous, material, fact, next === "private"));
    setApproval(next);
  }
  function reviewMaterial() {
    setPrivateMarks((previous) => {
      const updated = new Map(previous);
      updated.delete(material);
      return updated;
    });
    invalidateApproval();
  }
  const invalidateApproval = useCallback(() => {
    setApproval("unknown");
    setPublicationRevision((value) => value + 1);
  }, []);
  const anchor =
    document && selected
      ? { resume_id: document.resume_id, expected_version: document.version, target }
      : undefined;
  const readyToEdit =
    !!fact &&
    allowed &&
    !!edit.trim() &&
    edit.trim() !== fact &&
    !extra.length &&
    !conflict &&
    (!document || document.is_copy);
  const list = useCallback(
    async (signal?: AbortSignal) => {
      if (!owner) return;
      try {
        const result = await listResumesApiResumesGet({ signal });
        if (!signal?.aborted) {
          setDocuments((previous) => {
            const known = new Map(previous.map((item) => [item.id, item]));
            return result.items.map((row) => {
              const local = known.get(row.id);
              return local && local.version > row.version ? local : row;
            });
          });
          setFailed(false);
        }
      } catch {
        if (!signal?.aborted) setFailed(true);
      }
    },
    [owner]
  );
  const reset = useCallback(
    (text = "", nextTarget = "") => {
      setTarget(nextTarget);
      setEdit(text);
      setUndo(undefined);
      invalidateApproval();
      setComparison("");
      setAction("");
      setTeamResult("");
    },
    [invalidateApproval, setEdit]
  );
  const open = useCallback(
    async (id: string, signal?: AbortSignal, pending?: { target: string; edit: string }) => {
      if (!owner) return;
      if (!id) {
        setDocument(undefined);
        setConflict(false);
        setLatest(undefined);
        reset();
        return;
      }
      setBusy(true);
      try {
        assertAccount(owner);
        if (
          readAllDrafts().some((d) => d.owner_id === owner && d.remote_id === id && d.pending_sync)
        ) {
          toast.error("这份简历还有本机修改", "请在编辑器完成保存或解决冲突后再选取。");
          return;
        }
        const doc = await careerDocument({ resume_id: id }, { signal });
        if (signal?.aborted) return;
        assertAccount(owner);
        if (hasNewerDraft(owner, doc)) {
          toast.error("这份简历还有本机修改", "请回编辑器核对并保存后再试。");
          return;
        }
        const current = pending && doc.segments.find((row) => row.target === pending.target);
        setDocument(doc);
        setDocuments((items) =>
          items.map((row) =>
            row.id === doc.resume_id && row.version <= doc.version
              ? { ...row, title: doc.title, version: doc.version }
              : row
          )
        );
        setConflict(false);
        setLatest(undefined);
        if (current) {
          reset(pending.edit, current.target);
          toast.info("已保留拟替换的文字", "请先核对新原文并重新确认公开范围。");
        } else {
          reset();
        }
      } catch {
        if (!signal?.aborted) toast.error("未能读取稿件", "请刷新列表后重新选择。");
      } finally {
        if (!signal?.aborted) setBusy(false);
      }
    },
    [owner, toast, reset]
  );
  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      void list(controller.signal);
      if (initialId) void open(initialId, controller.signal);
    });
    return () => controller.abort();
  }, [list, open, initialId]);

  useEffect(() => {
    if (!document || !owner) return;
    return subscribeDraftCache(() => {
      if (hasNewerDraft(owner, document)) setConflict(true);
    });
  }, [document, owner]);

  useEffect(() => {
    if (!conflict || !document || !owner) return;
    const controller = new AbortController();
    void careerDocument({ resume_id: document.resume_id }, { signal: controller.signal })
      .then((current) => {
        if (controller.signal.aborted) return;
        assertAccount(owner);
        setLatest(current);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          toast.error("无法取回最新版本", "请复制修改后回编辑器核对。");
      });
    return () => controller.abort();
  }, [conflict, document, owner, toast]);

  function reload() {
    if (document && !busy) void open(document.resume_id, undefined, { target, edit });
  }

  function checkSaved() {
    if (!owner || !document) return false;
    assertAccount(owner);
    if (hasNewerDraft(owner, document)) {
      setConflict(true);
      return false;
    }
    return true;
  }
  async function copy(title: string) {
    if (!owner || !document || !checkSaved() || busy) return;
    setBusy(true);
    try {
      const result = await createCareerCopy({
        resume_id: document.resume_id,
        expected_version: document.version,
        title,
      });
      assertAccount(owner);
      if (containsPrivate) {
        setPrivateMarks((previous) => {
          const updated = new Map(previous);
          const protectedQuotes =
            previous.get(material) ??
            new Set(
              segments.filter((segment) => isPrivate(segment.text)).map((segment) => segment.text)
            );
          updated.set(result.resume_id, protectedQuotes);
          return updated;
        });
      }
      setDocument(result);
      setUndo(undefined);
      await list();
      toast.success("独立岗位副本已创建", "原稿和其他岗位稿保持不变。");
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) setConflict(true);
      else toast.error("副本创建未确认", "请先刷新我的简历，核实后再试。");
    } finally {
      setBusy(false);
    }
  }
  async function save(revert = false) {
    if (
      busy ||
      conflict ||
      (!revert && !readyToEdit) ||
      (revert && (!undo || undo.target !== target || undo.version !== (document?.version ?? 0)))
    )
      return;
    const replacement = (revert ? undo?.original : edit.trim()) ?? "";
    const original = fact;
    if (!replacement) return;
    if (!document) {
      if (/[\r\n]/.test(replacement)) {
        toast.error("每次只能替换一行");
        return;
      }
      setPasted(replaceLine(pasted, Number(target), replacement));
      setUndo(revert ? undefined : { target, original, replacement, version: 0 });
      setEdit(replacement);
      return;
    }
    if (!owner || !document.is_copy || !checkSaved()) return;
    setBusy(true);
    try {
      const next = await editCareerCopy(
        { resume_id: document.resume_id },
        { expected_version: document.version, target, original, replacement }
      );
      assertAccount(owner);
      setDocument(next);
      setEdit(replacement);
      setUndo(revert ? undefined : { target, original, replacement, version: next.version });
      setDocuments((items) =>
        items.map((item) =>
          item.id === next.resume_id ? { ...item, version: next.version } : item
        )
      );
      toast.success(
        revert ? "已撤销本次修改" : "已保存到岗位副本",
        next.title + " · v" + next.version
      );
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) setConflict(true);
      else toast.error("未确认保存结果", "原句和修改仍在，请核对云端版本。");
    } finally {
      setBusy(false);
    }
  }
  async function checkAttachment() {
    if (!owner || !document || conflict || containsPrivate || !checkSaved()) return;
    const detail = await loadAccountDraft(owner, document.resume_id);
    if (detail.pending_sync || detail.version !== document.version) {
      setConflict(true);
      return;
    }
    return detail;
  }
  function changePasted(text: string) {
    setPasted(text);
    reset();
  }
  function choose(key: string) {
    reset(segments.find((s) => s.target === key)?.text, key);
  }
  return {
    owner,
    agentOwner: enabled && !conflict ? owner : undefined,
    publicationRevision,
    isPrivate,
    restricted(id: string, parts: { text: string }[]) {
      return disclosureFor(privateMarks, id, parts).containsPrivate;
    },
    reviewMaterial,
    needsReview,
    containsPrivate,
    latest,
    reload,
    documents,
    document,
    busy,
    failed,
    conflict,
    target,
    pasted,
    edit,
    setEdit,
    stageSuggestion,
    clearSuggestion,
    undo,
    comparison,
    setComparison,
    action,
    setAction,
    teamResult,
    setTeamResult,
    invalidateApproval,
    visibility,
    setVisibility,
    segments,
    fact,
    extra,
    allowed,
    anchor,
    readyToEdit,
    list,
    open,
    copy,
    save,
    changePasted,
    choose,
    checkAttachment,
  };
}
