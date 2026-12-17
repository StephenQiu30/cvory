"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { UserIcon } from "lucide-react";
import { getMeApiAuthMeGet } from "@/api/auth";
import { EmailAuthDialog } from "@/components/auth/email-auth-dialog";
import {
  getStoredAuthSession,
  getServerAuthSession,
  subscribeAuthSession,
} from "@/lib/auth-session";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Item, ItemTitle, ItemContent, ItemDescription } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export function AccountDetails() {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  const [authOpen, setAuthOpen] = useState(false);
  const loginButton = useRef<HTMLButtonElement>(null);

  if (!session) {
    return (
      <>
        <Empty className="max-w-sm">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UserIcon />
            </EmptyMedia>
            <EmptyTitle>尚未登录账号</EmptyTitle>
            <EmptyDescription>
              使用邮箱验证码登录后，可查看账号信息并跨设备续写云端简历。
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button ref={loginButton} onClick={() => setAuthOpen(true)}>
              登录简序
            </Button>
          </EmptyContent>
        </Empty>
        <EmailAuthDialog
          open={authOpen}
          onOpenChange={setAuthOpen}
          onAuthenticated={() => setAuthOpen(false)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            loginButton.current?.focus();
          }}
        />
      </>
    );
  }

  return <Profile key={session.user.id} owner={session.user.id} />;
}

function Profile({ owner }: { owner: string }) {
  const [email, setEmail] = useState("");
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
          setEmail(user.email);
        else if (!controller.signal.aborted) setFailed(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [owner, attempt]);
  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="justify-items-center gap-2 text-center">
        <Avatar size="lg">
          <AvatarFallback>{email ? email[0].toUpperCase() : "…"}</AvatarFallback>
        </Avatar>
        <CardTitle role="heading" aria-level={1}>
          我的账号
        </CardTitle>
        <CardDescription>在编辑器中选择「同步云端」，即可跨设备续写。</CardDescription>
      </CardHeader>
      <CardContent>
        {failed ? (
          <Alert variant="destructive">
            <AlertDescription>
              账号信息读取失败。
              <Button
                variant="link"
                onClick={() => {
                  setFailed(false);
                  setAttempt((a) => a + 1);
                }}
              >
                重试
              </Button>
            </AlertDescription>
          </Alert>
        ) : email ? (
          <Item variant="muted">
            <ItemContent>
              <ItemDescription>邮箱地址</ItemDescription>
              <ItemTitle className="break-all">{email}</ItemTitle>
            </ItemContent>
          </Item>
        ) : (
          <Skeleton className="h-12 w-full" role="status" aria-label="正在读取邮箱" />
        )}
      </CardContent>
      <CardFooter>
        <Button asChild className="w-full">
          <Link href="/resumes">管理我的简历</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
