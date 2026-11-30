"use client";

import { isAxiosError } from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { sendOtpApiAuthOtpSendPost, verifyOtpApiAuthOtpVerifyPost } from "@/api/auth";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { setStoredAuthSession, type AuthSession } from "@/lib/request";

interface EmailAuthDialogProps {
  readonly onCloseAutoFocus: (event: Event) => void;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onAuthenticated: (session: AuthSession) => void;
}

interface Delivery {
  email: string;
  resendAt: number;
  expiresAt: number;
}

function requestError(error: unknown) {
  if (isAxiosError(error)) {
    const response = error.response;
    if (response && response.status < 500 && typeof response.data?.detail === "string") {
      return response.data.detail as string;
    }
    if (response?.status === 422) return "请检查邮箱地址和验证码的格式。";
  }
  return "暂时无法连接验证服务，请稍后重试。";
}

function VerificationForm({
  delivery,
  onDelivery,
  onCancel,
  onAuthenticated,
}: {
  delivery: Delivery | null;
  onDelivery: (delivery: Delivery) => void;
  onCancel: () => void;
  onAuthenticated: (session: AuthSession) => void;
}) {
  const [email, setEmail] = useState(delivery?.email ?? "");
  const [code, setCode] = useState("");
  const [now, setNow] = useState(Date.now);
  const [pending, setPending] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState<{ field: "email" | "code"; message: string } | null>(null);
  const request = useRef<AbortController | null>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const address = email.trim().toLowerCase();
  const receipt = delivery?.email === address ? delivery : null;
  const seconds = receipt ? Math.max(0, Math.ceil((receipt.resendAt - now) / 1000)) : 0;
  const expired = !!receipt && now >= receipt.expiresAt;
  const canVerify = !!receipt && !expired && /^\d{6}$/.test(code);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!receipt || expired) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [receipt, expired]);

  async function submit(event: FormEvent, action: "send" | "verify") {
    event.preventDefault();
    if (request.current || (action === "send" ? seconds > 0 : !canVerify)) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    request.current = controller;
    setPending(action);
    setError(null);
    try {
      if (action === "send") {
        const response = await sendOtpApiAuthOtpSendPost({ email: address }, options);
        if (controller.signal.aborted) return;
        const time = Date.now();
        setNow(time);
        setCode("");
        onDelivery({
          email: address,
          resendAt: time + response.retry_after_seconds * 1000,
          expiresAt: time + response.expires_in_seconds * 1000,
        });
        requestAnimationFrame(() => codeInput.current?.focus());
      } else {
        const session = await verifyOtpApiAuthOtpVerifyPost({ email: address, code }, options);
        if (controller.signal.aborted) return;
        try {
          setStoredAuthSession(session);
        } catch {
          setError({
            field: "code",
            message: "浏览器无法保存登录状态，请检查本机存储后重新获取验证码。",
          });
          return;
        }
        onAuthenticated(session);
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError({ field: action === "send" ? "email" : "code", message: requestError(cause) });
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setPending(null);
      }
    }
  }

  return (
    <>
      <form onSubmit={(event) => void submit(event, "send")}>
        <Field data-invalid={error?.field === "email"}>
          <FieldLabel htmlFor="auth-email">邮箱地址</FieldLabel>
          <div className="flex gap-2">
            <Input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              readOnly={pending !== null}
              aria-invalid={error?.field === "email"}
              aria-describedby={error?.field === "email" ? "email-error" : undefined}
              value={email}
              placeholder="name@example.com"
              onChange={(event) => {
                setEmail(event.target.value);
                setCode("");
                setError(null);
                setNow(Date.now());
              }}
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={!!pending || !address || seconds > 0}
            >
              {pending === "send" && <Spinner data-icon="inline-start" />}
              {seconds > 0 ? `${seconds} 秒后重发` : receipt ? "重新发送" : "获取验证码"}
            </Button>
          </div>
          {error?.field === "email" && <FieldError id="email-error">{error.message}</FieldError>}
        </Field>
      </form>
      {receipt && (
        <form id="auth-verify" onSubmit={(event) => void submit(event, "verify")}>
          <Field data-invalid={error?.field === "code"}>
            <FieldLabel htmlFor="auth-otp">6 位邮箱验证码</FieldLabel>
            <Input
              id="auth-otp"
              ref={codeInput}
              inputMode="numeric"
              pattern="[0-9]{6}"
              required
              autoComplete="one-time-code"
              maxLength={6}
              readOnly={pending !== null || expired}
              aria-invalid={error?.field === "code"}
              aria-describedby={error?.field === "code" ? "otp-error" : "otp-hint"}
              placeholder="输入 6 位数字验证码"
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setError(null);
              }}
            />
            <FieldDescription id="otp-hint">
              {expired ? "验证码已过期，请重新发送。" : "验证码已发送，请查收邮件。"}
            </FieldDescription>
            {error?.field === "code" && <FieldError id="otp-error">{error.message}</FieldError>}
          </Field>
        </form>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          取消
        </Button>
        <Button form="auth-verify" type="submit" disabled={!!pending || !canVerify}>
          {pending === "verify" && <Spinner data-icon="inline-start" />} 验证并继续
        </Button>
      </DialogFooter>
    </>
  );
}

export function EmailAuthDialog({
  open,
  onOpenChange,
  onAuthenticated,
  onCloseAutoFocus,
}: EmailAuthDialogProps) {
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>邮箱验证登录</DialogTitle>
          <DialogDescription>
            使用邮箱验证码登录，跨设备续写简历、管理岗位稿件和只读分享。
          </DialogDescription>
        </DialogHeader>
        {open && (
          <VerificationForm
            delivery={delivery}
            onDelivery={setDelivery}
            onCancel={() => onOpenChange(false)}
            onAuthenticated={(session) => {
              setDelivery(null);
              onAuthenticated(session);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
