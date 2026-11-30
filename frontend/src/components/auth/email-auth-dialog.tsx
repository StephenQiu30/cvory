"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel, FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { sendOtpApiAuthOtpSendPost, verifyOtpApiAuthOtpVerifyPost } from "@/api/auth";
import { setStoredAuthSession, type AuthSession } from "@/lib/request";

interface EmailAuthDialogProps {
  readonly onCloseAutoFocus: (event: Event) => void;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onAuthenticated: (session: AuthSession) => void;
}

export function EmailAuthDialog({
  open,
  onOpenChange,
  onAuthenticated,
  onCloseAutoFocus,
}: EmailAuthDialogProps) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState<{ field: "email" | "code"; message: string } | null>(null);

  const handleSendOtp = async () => {
    setError(null);
    setPending("send");
    try {
      await sendOtpApiAuthOtpSendPost({ email: email.trim() });
      setSent(true);
    } catch {
      setError({ field: "email", message: "验证码发送失败，请检查邮箱格式或稍后重试。" });
    } finally {
      setPending(null);
    }
  };

  const handleVerify = async () => {
    setError(null);
    setPending("verify");
    try {
      const session = await verifyOtpApiAuthOtpVerifyPost({
        email: email.trim(),
        code: code.trim(),
      });
      setStoredAuthSession(session);
      onAuthenticated(session);
      onOpenChange(false);
    } catch {
      setError({ field: "code", message: "验证码不正确或已过期，请重试。" });
    } finally {
      setPending(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>邮箱验证登录</DialogTitle>
          <DialogDescription>
            登录后可将当前简历认领到云端，支持跨设备自动保存、上传头像与生成只读分享链接。
          </DialogDescription>
        </DialogHeader>

        <FieldGroup>
          <Field data-invalid={error?.field === "email"}>
            <FieldLabel htmlFor="auth-email">邮箱地址</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="auth-email"
                autoComplete="email"
                aria-invalid={error?.field === "email"}
                aria-describedby={error?.field === "email" ? "email-error" : undefined}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={pending !== null || !email.trim()}
                onClick={() => void handleSendOtp()}
              >
                {pending === "send" && <Spinner data-icon="inline-start" />}{" "}
                {sent ? "重新发送" : "获取验证码"}
              </Button>
            </div>
            {error?.field === "email" && <FieldError id="email-error">{error.message}</FieldError>}
          </Field>

          {sent ? (
            <Field data-invalid={error?.field === "code"}>
              <FieldLabel htmlFor="auth-otp">6 位邮箱验证码</FieldLabel>
              <Input
                id="auth-otp"
                autoComplete="one-time-code"
                aria-invalid={error?.field === "code"}
                aria-describedby={error?.field === "code" ? "otp-error" : undefined}
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="输入 6 位数字验证码"
              />
              {error?.field === "code" && <FieldError id="otp-error">{error.message}</FieldError>}
            </Field>
          ) : null}
        </FieldGroup>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            type="button"
            disabled={pending !== null || !sent || code.trim().length !== 6}
            onClick={() => void handleVerify()}
          >
            {pending === "verify" && <Spinner data-icon="inline-start" />} 验证并继续
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
