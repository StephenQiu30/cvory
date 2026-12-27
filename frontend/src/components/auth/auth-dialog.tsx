"use client";

import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { DialogPanel } from "@/components/shared/dialogs";
import { useToast } from "@/components/shared/notifications";
import { loginProviders } from "./account-identity";
import { startOauth, exchangeOauth } from "@/api/auth";
import { BrandMark } from "@/components/layout/brand-mark";
import { Dialog, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PendingButton } from "@/components/shared/pending-button";
import { getStoredAuthSession, setStoredAuthSession, type AuthSession } from "@/lib/auth-session";

interface AuthDialogProps {
  readonly onCloseAutoFocus: (event: Event) => void;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onAuthenticated?: (session: AuthSession) => void;
}

function receiveCode(state: string, signal: AbortSignal) {
  return new Promise<string>((resolve, reject) => {
    const channel = new BroadcastChannel("cvory:" + state);
    const timer = setTimeout(() => finish(null), 300000);
    function finish(code: string | null) {
      clearTimeout(timer);
      channel.close();
      signal.removeEventListener("abort", abort);
      if (code) resolve(code);
      else reject(new Error("授权未完成，请重试"));
    }
    function abort() {
      finish(null);
    }
    signal.addEventListener("abort", abort);
    channel.onmessage = (event) => finish(event.data?.code);
  });
}

export function LoginButton({
  compact = false,
  onAuthenticated,
}: {
  compact?: boolean;
  onAuthenticated?: AuthDialogProps["onAuthenticated"];
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={trigger}
        size={compact ? "sm" : "default"}
        className="max-[821px]:min-h-11"
        onClick={() => setOpen(true)}
      >
        {compact ? "登录" : "登录简序"}
      </Button>
      <AuthDialog
        open={open}
        onOpenChange={setOpen}
        onAuthenticated={onAuthenticated}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      />
    </>
  );
}

export function AuthDialog({
  open,
  onOpenChange,
  onAuthenticated,
  onCloseAutoFocus,
}: AuthDialogProps) {
  const [pending, setPending] = useState("");
  const toast = useToast();
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), [open]);

  function cancel() {
    active.current?.abort();
    active.current = null;
    setPending("");
    toast.dismiss();
  }
  async function login(provider: API.OAuthStart["provider"]) {
    if (active.current) return;
    const popup = window.open("about:blank", "_blank", "popup,width=520,height=680");
    if (!popup) {
      toast.error("登录窗口被拦截", "请允许本站打开弹窗，然后重新登录。");
      return;
    }
    popup.opener = null;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    signal.addEventListener("abort", () => popup.close());
    setPending(provider);
    toast.dismiss();
    try {
      const { url, state, proof } = await startOauth({ provider }, { signal });
      signal.throwIfAborted();
      popup.location.replace(url);
      const code = await receiveCode(state, signal);
      const session = await exchangeOauth({ state, proof, code }, { signal });
      if (signal.aborted || getStoredAuthSession()) return;
      try {
        setStoredAuthSession(session);
      } catch {
        toast.error("无法保存登录状态", "请允许本站使用浏览器存储，然后重新登录。");
        return;
      }
      onAuthenticated?.(session);
      onOpenChange(false);
    } catch (cause) {
      if (!signal.aborted) {
        const response = isAxiosError(cause) ? cause.response : undefined;
        if (response?.status === 503 && response.data?.detail === "此登录方式尚未配置") {
          toast.error("此登录方式暂不可用", "请换一种方式登录。");
        } else if (response?.status === 429) {
          toast.error("登录尝试过于频繁", "请稍后再试。");
        } else {
          toast.error("登录未完成", "请重试，或换一种方式登录。");
        }
      }
    } finally {
      popup.close();
      if (active.current === controller) {
        active.current = null;
        setPending("");
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) cancel();
        onOpenChange(value);
      }}
    >
      <DialogPanel size="compact" className="gap-6 p-7" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader className="items-center gap-3">
          <div className="bg-muted flex size-11 items-center justify-center rounded-xl">
            <BrandMark />
          </div>
          <DialogTitle className="text-xl font-semibold tracking-tight">登录简序</DialogTitle>
          <DialogDescription className="sr-only">
            选择第三方账号，在新窗口完成授权。
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {loginProviders.map(({ key, label, icon: Icon }) =>
            pending && pending !== key ? (
              <Button key={key} variant="ghost" className="h-11" onClick={cancel}>
                取消授权
              </Button>
            ) : (
              <PendingButton
                key={key}
                variant={key === "github" ? "default" : "outline"}
                size="lg"
                className="h-11 gap-2.5"
                busy={pending === key}
                disabled={!!pending}
                icon={<Icon aria-hidden className="size-5" />}
                onClick={() => void login(key)}
              >
                使用 {label} 登录
              </PendingButton>
            )
          )}
        </div>
      </DialogPanel>
    </Dialog>
  );
}
