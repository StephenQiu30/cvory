"use client";

import { withDraftWrite } from "./storage/draft-cache";
import { create } from "zustand";
import { getMeApiAuthMeGet } from "@/api/auth";
import {
  getStoredAuthSession,
  setStoredAuthSession,
  subscribeAuthSession,
  type AuthSession,
} from "./auth-session";

type SessionState = {
  // undefined is the server snapshot. Only null means a confirmed guest.
  session: AuthSession | null | undefined;
  verification: "idle" | "checking" | "ready" | "failed";
};

export const useAccount = create<SessionState>(() => ({
  session: undefined,
  verification: "idle",
}));
export const useSession = () => useAccount((state) => state.session);

export const useAppearance = create<{
  theme: string | undefined;
  resolvedTheme: string | undefined;
  setTheme: (theme: string) => void;
}>(() => ({ theme: undefined, resolvedTheme: undefined, setTheme: () => {} }));

export function syncIdentity(user: API.AuthUserResponse) {
  const current = getStoredAuthSession();
  if (current?.user.id !== user.id) return;
  const previous = current.user;
  if (
    previous.display_name !== user.display_name ||
    previous.avatar_url !== user.avatar_url ||
    previous.email !== user.email ||
    previous.role !== user.role ||
    previous.provider !== user.provider
  )
    setStoredAuthSession({ ...current, user });
}

let pending: { session: AuthSession; request: Promise<void> } | undefined;

export function getLoginUser() {
  const session = getStoredAuthSession();
  if (!session) return Promise.resolve();
  if (pending?.session === session) return pending.request;
  useAccount.setState({ verification: "checking" });
  const request = getMeApiAuthMeGet()
    .then(async (user) => {
      // A logout, profile edit or token rotation supersedes this snapshot.
      if (getStoredAuthSession() !== session) return;
      if (user.id !== session.user.id) {
        await withDraftWrite(() => {
          if (getStoredAuthSession() === session) setStoredAuthSession(null, true);
        });
        return;
      }
      syncIdentity(user);
      useAccount.setState({ verification: "ready" });
    })
    .catch(() => {
      if (getStoredAuthSession() === session) useAccount.setState({ verification: "failed" });
    })
    .finally(() => {
      if (pending?.session === session) pending = undefined;
    });
  pending = { session, request };
  return request;
}

export function connectAccount() {
  function read() {
    const session = getStoredAuthSession();
    if (session === useAccount.getState().session) return;
    useAccount.setState({ session, verification: session ? "ready" : "idle" });
  }
  const unsubscribe = subscribeAuthSession(read);
  read();
  if (getStoredAuthSession() && !/^\/(print|share)(\/|$)/.test(location.pathname))
    void getLoginUser();
  return unsubscribe;
}
