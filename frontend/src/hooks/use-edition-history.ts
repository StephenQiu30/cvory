"use client";

import { useRef, useState } from "react";
import { edition, sameEdition, type Edition } from "@/lib/storage/authoring";
import type { LocalResumeDocument } from "@/lib/contract/contract";

interface Trail {
  past: Edition[];
  next: Edition[];
  at: Edition;
}
const empty = (doc: Edition): Trail => ({ past: [], next: [], at: edition(doc) });
const record = (list: Edition[], snapshot: Edition) => [...list.slice(-49), edition(snapshot)];

/** The owner of this hook is keyed by draft ID. A cloud pull or a write in another tab ends the trail. */
export function useEditionHistory(
  doc: LocalResumeDocument,
  save: (doc: LocalResumeDocument) => boolean
) {
  const [trail, setTrail] = useState(() => empty(doc));
  const group = useRef<Element | null>(null);
  const history = sameEdition(trail.at, doc) ? trail : empty(doc);
  if (history !== trail) setTrail(history);

  function change(
    update: (before: LocalResumeDocument) => LocalResumeDocument,
    groupTyping = true
  ) {
    const changed = update(doc);
    if (sameEdition(doc, changed)) return true;
    const active = groupTyping
      ? document.activeElement?.closest("input:not([type=file]),textarea,[contenteditable=true]")
      : null;
    const merge = !!active && active === group.current;
    group.current = active ?? null;
    if (!save(changed)) return false;
    setTrail({
      past: merge ? history.past : record(history.past, doc),
      next: [],
      at: edition(changed),
    });
    return true;
  }
  function step(forward: boolean) {
    const target = (forward ? history.next : history.past).at(-1);
    if (!target) return;
    group.current = null;
    if (!save({ ...doc, ...target })) return;
    setTrail({
      past: forward ? record(history.past, doc) : history.past.slice(0, -1),
      next: forward ? history.next.slice(0, -1) : record(history.next, doc),
      at: target,
    });
  }
  return {
    change,
    step,
    canUndo: !!history.past.length,
    canRedo: !!history.next.length,
    endGroup: () => {
      group.current = null;
    },
  };
}
