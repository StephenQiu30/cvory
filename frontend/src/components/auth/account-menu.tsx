"use client";
import { withDraftWrite } from "@/lib/storage/draft-cache";
import { useSession } from "@/lib/client-state";

import { Skeleton } from "@/components/ui/skeleton";
import { IconButton } from "@/components/shared/icon-button";
import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { accountLinks } from "@/components/layout/navigation-config";
import { LogOut } from "lucide-react";
import { ActionMenuContent } from "@/components/shared/action-menu";
import { useToast } from "@/components/shared/notifications";
import { logoutApiAuthLogoutPost } from "@/api/auth";
import { LoginButton } from "@/components/auth/auth-dialog";
import { AccountAvatar, AccountIdentity, accountName } from "./account-identity";

import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getStoredAuthSession, setStoredAuthSession } from "@/lib/auth-session";
import { assertAccount } from "@/lib/storage/account-drafts";
import { getLocalDraftsSnapshot } from "@/lib/storage/local-drafts";
import { ensureRemoteDraft } from "@/lib/storage/claim-draft";
import { flushPendingDraft } from "@/lib/storage/sync-draft";
import { VersionConflictError } from "@/lib/request";

export function AccountMenu({ disabled = false }: { disabled?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const [pending, setPending] = useState(false);
  const toast = useToast();
  const working = useRef(false);

  async function signOut() {
    if (!session || working.current) return;
    const owner = session.user.id;
    working.current = true;
    toast.dismiss();
    setPending(true);
    try {
      for (const doc of getLocalDraftsSnapshot()) {
        if (doc.owner_id === owner && doc.pending_sync) {
          assertAccount(owner);
          if (!doc.remote_id) await ensureRemoteDraft(doc.id, owner);
          await flushPendingDraft(doc.id);
        }
      }
      assertAccount(owner);
      const current = getStoredAuthSession()!;
      await logoutApiAuthLogoutPost({ refresh_token: current.refresh_token });
      await withDraftWrite(() => {
        if (getStoredAuthSession()?.user.id === owner) setStoredAuthSession(null, true);
      });
    } catch (cause) {
      if (getStoredAuthSession()?.user.id === owner)
        toast.error(
          "未能退出登录",
          cause instanceof VersionConflictError
            ? "请先在编辑器处理稿件的同步冲突，再退出登录。"
            : "请检查网络和稿件同步状态后重试。"
        );
    } finally {
      working.current = false;
      setPending(false);
    }
  }

  if (session === undefined) return <Skeleton aria-hidden className="size-8 rounded-full" />;
  if (!session)
    return (
      <LoginButton
        compact
        onAuthenticated={pathname === "/" ? () => router.push("/resumes") : undefined}
      />
    );

  const { user } = session;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton
          size="icon-lg"
          className="rounded-full"
          label="账号菜单"
          title={accountName(user)}
          disabled={disabled || pending}
          aria-busy={pending}
        >
          <AccountAvatar src={user.avatar_url} email={user.email} name={accountName(user)} />
        </IconButton>
      </DropdownMenuTrigger>
      <ActionMenuContent align="end" sideOffset={8} className="w-68 max-w-[calc(100vw-2rem)]">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="p-3">
            <AccountIdentity user={user} />
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {accountLinks
            .filter(({ href }) => href !== "/admin" || user.role === "admin")
            .map(({ href, label, icon: Icon }) => (
              <DropdownMenuItem key={href} asChild>
                <Link
                  href={href}
                  aria-current={
                    pathname === href
                      ? "page"
                      : pathname.startsWith(href + "/")
                        ? "location"
                        : undefined
                  }
                  className="aria-[current]:bg-muted"
                >
                  <Icon />
                  {label}
                </Link>
              </DropdownMenuItem>
            ))}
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
  );
}
