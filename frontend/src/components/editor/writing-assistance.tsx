"use client";

import { ListChecks, MessagesSquare, PenLine } from "lucide-react";
import { Text } from "@/components/ui/typeset";
import { useLayoutEffect, useRef, useState } from "react";
import { RoleWriting } from "@/components/career/role-writing";
import { Assistance } from "@/components/career/assistance";
import { Button } from "@/components/ui/button";
import { getStoredAuthSession } from "@/lib/auth-session";
import { getLocalDraftById } from "@/lib/storage/local-drafts";
import { withDraftWrite } from "@/lib/storage/draft-cache";
import { sameRevision, updateSection } from "@/lib/storage/authoring";
import { writingTarget, type Cursor, type writingSelection } from "@/lib/storage/writing-selection";
import { unsupportedNumbers } from "@/lib/storage/career";
import type { useEditorDocument } from "./use-editor-document";
import type { useAuthoring } from "./use-authoring";

const tasks = [
  { goal: "rewrite", icon: PenLine },
  { goal: "evidence", icon: ListChecks },
  { goal: "interview", icon: MessagesSquare },
] as const;
export type WritingTask = (typeof tasks)[number]["goal"] | "tailor";
export interface Editing {
  editor: ReturnType<typeof useAuthoring>;
  state: ReturnType<typeof useEditorDocument>;
}

interface Props extends Editing {
  quote: NonNullable<ReturnType<typeof writingSelection>>;
  html: string;
  task?: WritingTask;
  userPrompt?: string;
  onReplace: (cursor: Cursor, html: string) => void;
  onRunChange: (active: boolean) => void;
}

export function WritingAssistance({
  editor,
  state,
  quote,
  html,
  task,
  userPrompt,
  onReplace,
  onRunChange,
}: Props) {
  const { doc, authSession, history, toast, unsaved } = state;
  const { section, item, pending, stale } = editor;
  const owner = authSession?.user.id;
  const [trialChange, setTrialChange] = useState<{
    before: string;
    after: string;
    original: Cursor;
  }>();
  const scope = JSON.stringify([
    doc.id,
    doc.remote_id,
    doc.version,
    doc.updated_at,
    doc.pending_sync,
    history.generation,
    section?.id,
    item?.id,
    pending?.item ?? pending?.section,
    quote.index,
    quote.range_start,
    quote.range_end,
  ]);
  const lifetime = useRef<AbortSignal | null>(null);
  useLayoutEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller.signal;
    return () => controller.abort();
  }, [owner, scope, html, unsaved, stale]);
  if (!section) return null;
  if (!owner)
    return (
      <Button variant="secondary" className="mobile-control" onClick={state.login}>
        登录后使用写作辅助
      </Button>
    );
  if (
    stale ||
    unsaved ||
    (doc.owner_id && doc.owner_id !== owner) ||
    state.cloudSyncState === "conflict"
  )
    return <Text role="status">请先处理保存或版本冲突，再根据当前文字生成建议。</Text>;
  if (doc.pending_sync && !pending)
    return <Text role="status">正在等待本次修改同步，完成后即可预览选段。</Text>;

  const input: API.AgentInput = { capability: "rewrite", source: quote.source, context: "" };
  const sectionId = section.id;
  const itemId = item?.id;
  async function prepareInput(): Promise<API.AgentInput> {
    if (!doc.remote_id || pending) return input;
    const sectionIndex = doc.content.sections.findIndex((s) => s.id === sectionId);
    const itemIndex = doc.content.sections[sectionIndex].items.findIndex((i) => i.id === itemId);
    return {
      ...input,
      resume_id: doc.remote_id,
      expected_version: doc.version,
      target: await writingTarget(sectionId, sectionIndex, itemId ?? null, itemIndex, quote.index),
      range_start: quote.range_start,
      range_end: quote.range_end,
    };
  }

  async function replace({ suggestion }: API.AgentCandidate, supplement = "") {
    if (!suggestion.trim() || suggestion === quote.source) return;
    if (unsupportedNumbers([quote.source, supplement].join(" "), suggestion).length) {
      toast.info("建议含有原文未提及的数字，请先核实。");
      return;
    }
    const active = lifetime.current;
    const next = quote.replace(suggestion);
    try {
      await withDraftWrite(() => {
        const live = getLocalDraftById(doc.id);
        if (
          !active ||
          active.aborted ||
          getStoredAuthSession()?.user.id !== owner ||
          !live ||
          !sameRevision(live, doc) ||
          live.version !== doc.version ||
          live.updated_at !== doc.updated_at ||
          live.pending_sync !== doc.pending_sync
        ) {
          toast.info("内容已变化，请重新选择原句。");
          return;
        }
        if (pending) {
          editor.editBody(next);
          setTrialChange({ before: html, after: next, original: quote.cursorAfter(quote.source) });
          onReplace(quote.cursorAfter(suggestion), next);
          toast.success("已替换试填选段，确认添加后才会写入简历。");
          return;
        }
        const saved = editor.change((content) =>
          updateSection(content, sectionId, (s) =>
            itemId
              ? {
                  ...s,
                  items: s.items.map((row) =>
                    row.id === itemId ? { ...row, content_html: next } : row
                  ),
                }
              : { ...s, rich_text_html: next }
          )
        );
        if (saved) {
          onReplace(quote.cursorAfter(suggestion), next);
          toast.success("已替换当前选段，可在编辑器中撤销。");
        }
      });
    } catch {
      toast.error("未能替换选段", "请保留原文，检查本机存储后重试。");
    }
  }
  return (
    <div className="grid min-w-0 gap-2">
      {pending && trialChange?.after === html && (
        <Button
          variant="ghost"
          onClick={() => {
            editor.editBody(trialChange.before);
            onReplace(trialChange.original, trialChange.before);
            setTrialChange(undefined);
          }}
        >
          恢复试填原文
        </Button>
      )}
      {task === "tailor" ? (
        <RoleWriting
          key={scope}
          owner={owner}
          input={input}
          prepareInput={prepareInput}
          onRunChange={onRunChange}
          onApply={replace}
          expanded
          useLabel={pending ? "替换试填选段" : "替换当前选段"}
        />
      ) : (
        <Assistance
          input={input}
          scope={scope}
          prepareInput={prepareInput}
          owner={owner}
          choices={task ? tasks.filter(({ goal }) => goal === task) : tasks}
          userPrompt={userPrompt}
          onUse={replace}
          onRunChange={onRunChange}
          useLabel={(candidate) =>
            candidate.suggestion === quote.source
              ? undefined
              : pending
                ? "替换试填选段"
                : "替换当前选段"
          }
        />
      )}
    </div>
  );
}
