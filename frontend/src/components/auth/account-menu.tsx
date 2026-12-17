"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { logoutApiAuthLogoutPost } from "@/api/auth";
import { EmailAuthDialog } from "@/components/auth/email-auth-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getServerAuthSession,
  getStoredAuthSession,
  setStoredAuthSession,
  subscribeAuthSession,
} from "@/lib/auth-session";
import { assertAccount } from "@/lib/storage/account-drafts";
import { getLocalDraftsSnapshot } from "@/lib/storage/local-drafts";
import { flushPendingDraft } from "@/lib/storage/sync-draft";
import { VersionConflictError } from "@/lib/request";

export function AccountMenu({ disabled = false }: { disabled?: boolean }) {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  const [authOpen, setAuthOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const working = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const loginTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("login") === "1") {
      params.delete("login");
      const query = params.toString();
      const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
      window.history.replaceState(window.history.state, "", nextUrl);
      if (!getStoredAuthSession()) {
        queueMicrotask(() => setAuthOpen(true));
      }
    }
  }, []);

  async function signOut() {
    if (!session || working.current) return;
    const owner = session.user.id;
    working.current = true;
    setPending(true);
    try {
      for (const doc of getLocalDraftsSnapshot()) {
        if (doc.owner_id === owner && doc.pending_sync) {
          assertAccount(owner);
          await flushPendingDraft(doc.id);
        }
      }
      assertAccount(owner);
      const current = getStoredAuthSession()!;
      await logoutApiAuthLogoutPost({ refresh_token: current.refresh_token });
      if (getStoredAuthSession()?.user.id === owner) setStoredAuthSession(null, true);
    } catch (cause) {
      if (getStoredAuthSession()?.user.id === owner)
        setError(
          cause instanceof VersionConflictError
            ? "请先在编辑器处理稿件的同步冲突，再退出登录。"
            : "暂时无法完成退出。请检查网络和稿件同步状态后重试。"
        );
    } finally {
      working.current = false;
      setPending(false);
    }
  }

  if (!session) {
    return (
      <>
        <Button ref={loginTrigger} size="sm" onClick={() => setAuthOpen(true)}>
          登录
        </Button>
        <EmailAuthDialog
          open={authOpen}
          onOpenChange={setAuthOpen}
          onAuthenticated={() => setAuthOpen(false)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            loginTrigger.current?.focus();
          }}
        />
      </>
    );
  }

  const email = session.user.email;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            variant="ghost"
            size="icon"
            aria-label="账号菜单"
            title={email}
            disabled={disabled || pending}
            aria-busy={pending}
          >
            <Avatar size="sm">
              <AvatarFallback>{email.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-w-[calc(100vw-2rem)] min-w-48">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="break-all">{email}</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link href="/account">我的账号</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/resumes">我的简历</Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => void signOut()}>退出登录</DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={!!error}
        onOpenChange={(open) => {
          if (!open) setError("");
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>退出未完成</DialogTitle>
            <DialogDescription>{error}</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </>
  );
}
