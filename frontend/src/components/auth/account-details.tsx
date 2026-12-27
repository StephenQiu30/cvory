"use client";

import { ReloadAction } from "@/components/shared/notifications";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { UserIcon, ChevronRight, Files } from "lucide-react";
import { EmptyState, LoadingState } from "@/components/shared/feedback";
import { getMeApiAuthMeGet } from "@/api/auth";
import { LoginButton } from "@/components/auth/auth-dialog";
import {
  getStoredAuthSession,
  getServerAuthSession,
  subscribeAuthSession,
} from "@/lib/auth-session";
import { AccountAvatar, AccountMeta } from "./account-identity";
import {
  Item,
  ItemTitle,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemActions,
} from "@/components/ui/item";

export function AccountDetails() {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  if (!session)
    return (
      <EmptyState icon={UserIcon} title="尚未登录账号">
        <LoginButton />
      </EmptyState>
    );
  return <Profile key={session.user.id} owner={session.user.id} />;
}

function Profile({ owner }: { owner: string }) {
  const [userInfo, setUserInfo] = useState<API.AuthUserResponse>();

  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getMeApiAuthMeGet({ signal: controller.signal })
      .then((user) => {
        if (
          !controller.signal.aborted &&
          user.id === owner &&
          getStoredAuthSession()?.user.id === owner
        )
          setUserInfo(user);
        else if (!controller.signal.aborted) setFailed(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [owner, attempt]);
  return (
    <section className="flex w-full min-w-0 flex-col gap-4">
      {failed ? (
        <ReloadAction
          subject="账号信息"
          onRetry={() => {
            setFailed(false);
            setAttempt((a) => a + 1);
          }}
        />
      ) : userInfo ? (
        <Item variant="muted">
          <AccountAvatar email={userInfo.email} size="lg" />
          <ItemContent className="min-w-0">
            <ItemTitle className="break-all">{userInfo.email}</ItemTitle>
            <ItemDescription>
              <AccountMeta user={userInfo} />
            </ItemDescription>
          </ItemContent>
        </Item>
      ) : (
        <LoadingState label="正在读取账号" className="h-16" />
      )}
      <Item asChild variant="outline">
        <Link href="/resumes">
          <ItemMedia variant="icon">
            <Files />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>我的简历</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ChevronRight className="size-4" aria-hidden />
          </ItemActions>
        </Link>
      </Item>
    </section>
  );
}
