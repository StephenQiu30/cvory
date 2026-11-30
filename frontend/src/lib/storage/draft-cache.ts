import { CVORY_CONTRACT_VERSION, type LocalResumeDocument } from "@/lib/contract/contract";

export const STORAGE_KEY = `cvory:v${CVORY_CONTRACT_VERSION}:drafts`;
const DRAFTS_CHANGED_EVENT = "cvory:drafts-changed";

export function readAllDrafts(): LocalResumeDocument[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (item): item is LocalResumeDocument =>
          typeof item === "object" &&
          item !== null &&
          (item as { contract_version?: unknown }).contract_version === CVORY_CONTRACT_VERSION &&
          typeof (item as { id?: unknown }).id === "string"
      )
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  } catch {
    return [];
  }
}

export function writeAllDrafts(drafts: readonly LocalResumeDocument[]): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    const sorted = [...drafts].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const serialized = JSON.stringify(sorted);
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
