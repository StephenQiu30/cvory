import { z } from "zod";
import {
  CVORY_CONTRACT_VERSION,
  MAX_NAMED_EDITIONS,
  storedResumeSchema,
  type LocalResumeDocument,
} from "@/lib/contract/contract";

export const STORAGE_KEY = `cvory:v${CVORY_CONTRACT_VERSION}:drafts`;
const DRAFTS_CHANGED_EVENT = "cvory:drafts-changed";

const editionSchema = storedResumeSchema.omit({ contract_version: true }).extend({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(40),
  saved_at: z.iso.datetime(),
});

const localSchema = storedResumeSchema.extend({
  named_editions: z.array(editionSchema).max(MAX_NAMED_EDITIONS).optional(),
  previous_edition: editionSchema.optional(),
  id: z.string().min(1),
  version: z.number().int().nonnegative(),
  updated_at: z.string(),
  remote_id: z.string().optional(),
  owner_id: z.string().optional(),
  pending_sync: z.string().optional(),
  share_enabled: z.boolean().optional(),
  share_token: z.string().nullish(),
});

const damaged = "部分本机记录无法读取，已暂停写入。请勿清除浏览器数据。";
const blocked = "无法访问本机存储，请检查浏览器权限后重试。";
type Cache = { raw?: string | null; drafts: LocalResumeDocument[]; error: string | null };
let cached: Cache | undefined;
// Keep the exact original objects for other drafts, including fields we don't own.
const originals = new WeakMap<LocalResumeDocument, unknown>();

function snapshot(): Cache {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return { drafts: [], error: blocked };
  }
  if (cached?.raw === raw) return cached;
  const drafts: LocalResumeDocument[] = [];
  let error: string | null = null;
  try {
    const rows: unknown = raw === null ? [] : JSON.parse(raw);
    if (Array.isArray(rows)) {
      const ids = new Set<string>();
      for (const row of rows) {
        const parsed = localSchema.safeParse(row);
        if (!parsed.success || ids.has(parsed.data.id)) {
          error = damaged;
          continue;
        }
        ids.add(parsed.data.id);
        originals.set(parsed.data, row);
        drafts.push(parsed.data);
      }
      drafts.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    } else error = damaged;
  } catch {
    error = damaged;
  }
  cached = { raw, drafts, error };
  return cached;
}

export function draftStorageIssue() {
  return typeof window === "undefined" ? null : snapshot().error;
}

export function readAllDrafts(): LocalResumeDocument[] {
  return typeof window === "undefined" ? [] : snapshot().drafts.slice();
}

// Mutations are synchronous. The source belongs to this operation, never to a prior read.
export function mutateDrafts(
  change: (drafts: readonly LocalResumeDocument[]) => readonly LocalResumeDocument[] | null
): boolean {
  if (typeof window === "undefined") return false;
  if (window.navigator?.locks && !holdingWriteLock) return false;
  const source = snapshot();
  if (source.error || source.raw === undefined) return false;
  const drafts = change(source.drafts);
  if (!drafts) return false;
  if (drafts === source.drafts) return true;
  try {
    const sorted = [...drafts].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const serialized = JSON.stringify(sorted.map((doc) => originals.get(doc) ?? doc));
    if (window.localStorage.getItem(STORAGE_KEY) !== source.raw) return false;
    window.localStorage.setItem(STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(DRAFTS_CHANGED_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function subscribeDraftCache(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const onChange = () => callback();
  window.addEventListener("storage", onChange);
  window.addEventListener(DRAFTS_CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(DRAFTS_CHANGED_EVENT, onChange);
  };
}

let holdingWriteLock = false;

export function inDraftWrite() {
  return holdingWriteLock;
}

// All tabs share one collection. Hold this lock only during synchronous local work.
export async function withDraftWrite<T>(change: () => T): Promise<T> {
  const locks = typeof window !== "undefined" && window.navigator?.locks;
  function run() {
    holdingWriteLock = true;
    try {
      return change();
    } finally {
      holdingWriteLock = false;
    }
  }
  return !locks ? run() : locks.request("cvory:drafts:write", run);
}
