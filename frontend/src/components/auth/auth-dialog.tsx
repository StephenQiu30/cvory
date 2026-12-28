"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { X } from "lucide-react";
import { DialogPanel } from "@/components/shared/dialogs";
import { useToast } from "@/components/shared/notifications";
import { loginProviders } from "./account-identity";
import { startOauth, exchangeOauth, getAuthProviders } from "@/api/auth";

import {
  Dialog,
  DialogClose,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FieldError, FieldGroup, FieldSeparator } from "@/components/ui/field";
import { PendingButton } from "@/components/shared/pending-button";
import AnimatedContent from "@/components/react-bits/AnimatedContent";
import { SpotlightCard } from "@/components/shared/spotlight-card";
import { getStoredAuthSession, setStoredAuthSession, type AuthSession } from "@/lib/auth-session";
import { PasswordForm } from "./password-form";

const conflictHints = new Map([
  ["该邮箱已绑定 GitHub", "请使用 GitHub 登录，继续访问原有简历。"],
  ["该邮箱已绑定 Google", "请使用 Google 登录，继续访问原有简历。"],
  ["该邮箱已注册密码账号", "请使用邮箱和密码登录，继续访问原有简历。"],
  ["邮箱已被使用，请换用原账号或联系管理员", "请使用原登录方式或联系管理员。"],
]);

interface AuthDialogProps {
  readonly description?: string;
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
    if (signal.aborted) abort();
  });
}

export function LoginButton({
  compact = false,
  description,
  onAuthenticated,
}: {
  compact?: boolean;
  description?: string;
  onAuthenticated?: AuthDialogProps["onAuthenticated"];
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button ref={trigger} className="max-[821px]:min-h-11" onClick={() => setOpen(true)}>
        {compact ? "登录" : "登录简序"}
      </Button>
      <AuthDialog
        open={open}
        description={description}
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
  description = "在不同设备上继续编辑已同步的简历。",
  open,
  onOpenChange,
  onAuthenticated,
  onCloseAutoFocus,
}: AuthDialogProps) {
  const [conflict, setConflict] = useState<string | null>(null);
  const [pending, setPending] = useState<API.OAuthStart["provider"] | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [providerResult, setProviderResult] = useState<{
    attempt: number;
    data?: API.AuthProviders;
    error?: boolean;
  } | null>(null);
  const [providerAttempt, setProviderAttempt] = useState(0);
  const providers = providerResult?.attempt === providerAttempt ? providerResult.data : null;
  const providerError = providerResult?.attempt === providerAttempt && providerResult.error;
  const toast = useToast();
  const active = useRef<AbortController | null>(null);
  const providerButton = useRef<HTMLButtonElement | null>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  useEffect(() => () => active.current?.abort(), [open]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    getAuthProviders({ signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted)
          setProviderResult({ attempt: providerAttempt, data: result });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setProviderResult({ attempt: providerAttempt, error: true });
      });
    return () => controller.abort();
  }, [open, providerAttempt]);

  // Both providers are disabled while the popup is open. Keep a usable tab stop.
  useEffect(() => {
    if (open && pending) {
      cancelButton.current?.focus();
    } else {
      if (open) providerButton.current?.focus();
      providerButton.current = null;
    }
  }, [open, pending]);

  function cancel() {
    setConflict(null);
    active.current?.abort();
    active.current = null;
    setPending(null);
    setPasswordBusy(false);
    toast.dismiss();
  }

  function complete(session: AuthSession) {
    if (getStoredAuthSession()) return;
    try {
      setStoredAuthSession(session);
    } catch {
      toast.error("无法保存登录状态", "请允许本站使用浏览器存储，然后重新登录。");
      return;
    }
    setMode("login");
    onAuthenticated?.(session);
    onOpenChange(false);
  }

  async function login(provider: API.OAuthStart["provider"], trigger: HTMLButtonElement) {
    if (active.current) return;
    const popup = window.open("about:blank", "_blank", "popup,width=520,height=680");
    if (!popup) {
      toast.error("登录窗口被拦截", "请允许本站打开弹窗，然后重新登录。");
      return;
    }
    popup.opener = null;
    providerButton.current = trigger;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    signal.addEventListener("abort", () => popup.close());
    setConflict(null);
    setPending(provider);
    toast.dismiss();
    try {
      const { url, state, proof } = await startOauth({ provider }, { signal });
      signal.throwIfAborted();
      popup.location.replace(url);
      const code = await receiveCode(state, signal);
      const session = await exchangeOauth({ state, proof, code }, { signal });
      if (!signal.aborted) complete(session);
    } catch (cause) {
      if (!signal.aborted) {
        const response = isAxiosError(cause) ? cause.response : undefined;
        const detail = response?.data?.detail;
        if (response?.status === 400 && conflictHints.has(detail)) {
          setConflict(detail);
        } else if (response?.status === 503 && response.data?.detail === "此登录方式尚未配置") {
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
        setPending(null);
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) {
          cancel();
          setMode("login");
        }
        onOpenChange(value);
      }}
    >
      <DialogPanel
        size="compact"
        data-compact-toast="bottom"
        showCloseButton={false}
        className="w-[calc(100%-2rem)] max-w-sm gap-0 overflow-x-hidden p-0 transition-none md:max-w-3xl md:grid-cols-2"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <div
          aria-hidden="true"
          data-auth-art=""
          className="bg-muted relative isolate hidden overflow-clip md:block"
        >
          <SpotlightCard>
            <AnimatedContent
              trigger="mount"
              className="absolute inset-0"
              distance={14}
              scale={0.97}
              duration={0.4}
            >
              <Image
                src="/brand/resume-stack.webp"
                alt=""
                fill
                unoptimized
                className="object-contain px-[8%] drop-shadow-xl"
              />
            </AnimatedContent>
          </SpotlightCard>
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-6 p-6 py-9 md:p-8">
          <DialogHeader className="items-center text-center sm:text-center">
            <DialogTitle className="text-2xl font-bold">
              {mode === "register" ? "注册简序" : "登录简序"}
            </DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {open && (
            <PasswordForm
              mode={mode}
              onModeChange={(next) => {
                setConflict(null);
                setMode(next);
              }}
              disabled={!!pending}
              onBusyChange={(busy) => {
                if (busy) setConflict(null);
                setPasswordBusy(busy);
              }}
              onAuthenticated={complete}
            >
              {(providers?.github || providers?.google) && (
                <>
                  <FieldSeparator>或使用以下方式继续</FieldSeparator>
                  <FieldGroup className="grid auto-cols-fr grid-flow-col gap-3" aria-live="polite">
                    {loginProviders
                      .filter(({ key }) => providers?.[key])
                      .map(({ key, label, icon: Icon }) => (
                        <PendingButton
                          key={key}
                          variant="outline"
                          size="lg"
                          type="button"
                          aria-label={pending === key ? `等待 ${label} 授权` : `使用 ${label} 登录`}
                          className="min-h-10"
                          busy={pending === key}
                          disabled={!!pending || passwordBusy}
                          icon={<Icon aria-hidden data-icon="inline-start" />}
                          onClick={(event) => void login(key, event.currentTarget)}
                        >
                          {label}
                        </PendingButton>
                      ))}
                  </FieldGroup>
                </>
              )}
              {conflict && (
                <FieldError>
                  {conflict}。{conflictHints.get(conflict)}
                </FieldError>
              )}
              {providerError && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setProviderAttempt((value) => value + 1)}
                >
                  重试加载其他登录方式
                </Button>
              )}
              {pending && (
                <Button type="button" ref={cancelButton} variant="link" onClick={cancel}>
                  取消授权
                </Button>
              )}
            </PasswordForm>
          )}
        </div>
        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute top-2 right-2 max-[821px]:size-11 pointer-coarse:size-11"
            aria-label="关闭"
          >
            <X aria-hidden />
          </Button>
        </DialogClose>
      </DialogPanel>
    </Dialog>
  );
}
