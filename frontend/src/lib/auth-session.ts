import { readAllDrafts, writeAllDrafts } from "./storage/draft-cache";

const AUTH_STORAGE_KEY = "cvory:v1:auth";

export interface AuthSession {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly user: {
    readonly id: string;
    readonly email: string;
  };
}

const AUTH_CHANGED_EVENT = "cvory:auth-changed";
let cachedRaw: string | null = null;
let cachedSession: AuthSession | null = null;

export function getStoredAuthSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw === cachedRaw) return cachedSession;
    const parsed = raw ? (JSON.parse(raw) as AuthSession) : null;
    cachedSession = parsed?.user?.id && parsed.access_token && parsed.refresh_token ? parsed : null;
    cachedRaw = raw;
    return cachedSession;
  } catch {
    return null;
  }
}

export const getServerAuthSession = () => null;

export function subscribeAuthSession(callback: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === AUTH_STORAGE_KEY || event.key === null) callback();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(AUTH_CHANGED_EVENT, callback);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(AUTH_CHANGED_EVENT, callback);
  };
}

export function setStoredAuthSession(session: AuthSession | null, preservePending = false): void {
  if (typeof window === "undefined") return;
  const previous = getStoredAuthSession();
  if (previous && previous.user.id !== session?.user.id) {
    const drafts = readAllDrafts();
    const retained = drafts.filter(
      (draft) =>
        !draft.remote_id ||
        (draft.owner_id && draft.owner_id !== previous.user.id) ||
        ((preservePending || session) && draft.pending_sync && draft.owner_id === previous.user.id)
    );
    if (drafts.length !== retained.length && !writeAllDrafts(retained)) {
      throw new Error("无法清除账号缓存，请重试。");
    }
  }
  if (session) window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  else window.localStorage.removeItem(AUTH_STORAGE_KEY);
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}
