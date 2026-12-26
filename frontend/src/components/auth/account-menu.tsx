"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Files, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { ActionMenuContent } from "@/components/shared/action-menu";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { logoutApiAuthLogoutPost } from "@/api/auth";
import { LoginButton } from "@/components/auth/auth-dialog";
import { AccountAvatar, AccountMeta } from "./account-identity";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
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
  const router = useRouter();
  const pathname = usePathname();
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const working = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);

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

  if (!session)
    return (
      <LoginButton
        compact
        onAuthenticated={pathname === "/" ? () => router.push("/resumes") : undefined}
      />
    );

  const { user } = session;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            variant="ghost"
            size="icon"
            className="rounded-full max-[821px]:size-11"
            aria-label="账号菜单"
            title={user.email}
            disabled={disabled || pending}
            aria-busy={pending}
          >
            <AccountAvatar email={user.email} />
          </Button>
        </DropdownMenuTrigger>
        <ActionMenuContent sideOffset={8} className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex flex-col gap-1 py-2">
              <span className="text-foreground text-sm break-all">{user.email}</span>
              <AccountMeta user={user} />
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem asChild>
              <Link href="/account">
                <UserRound />
                我的账号
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/resumes">
                <Files />
                我的简历
              </Link>
            </DropdownMenuItem>
            {user.role === "admin" && (
              <DropdownMenuItem asChild>
                <Link href="/admin">
                  <ShieldCheck />
                  平台管理
                </Link>
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => void signOut()}>
              <LogOut />
              退出登录
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </ActionMenuContent>
      </DropdownMenu>
      {error && (
        <ConfirmDialog
          title="退出未完成"
          description={error}
          onDismiss={() => setError("")}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        />
      )}
    </>
  );
}
