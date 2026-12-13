"use client";

import { REGEXP_ONLY_DIGITS } from "input-otp";
import { BrandMark } from "@/components/layout/brand-mark";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { isAxiosError } from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { sendOtpApiAuthOtpSendPost, verifyOtpApiAuthOtpVerifyPost } from "@/api/auth";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Mail } from "lucide-react";
import Link from "next/link";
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
  onChangeEmail,
  onAuthenticated,
}: {
  delivery: Delivery | null;
  onDelivery: (delivery: Delivery) => void;
  onChangeEmail: () => void;
  onAuthenticated: (session: AuthSession) => void;
}) {
  const [email, setEmail] = useState(delivery?.email ?? "");
  const [code, setCode] = useState("");
  const [now, setNow] = useState(Date.now);
  const [pending, setPending] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState<{ field: "email" | "code"; message: string } | null>(null);
  const request = useRef<AbortController | null>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const previousReceipt = useRef<Delivery | null>(null);
  const address = email.trim().toLowerCase();
  const receipt = delivery?.email === address ? delivery : null;
  const seconds = receipt ? Math.max(0, Math.ceil((receipt.resendAt - now) / 1000)) : 0;
  const expired = !!receipt && now >= receipt.expiresAt;
  const canVerify = !!receipt && !expired && /^\d{6}$/.test(code);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (receipt) codeInput.current?.focus();
    else if (previousReceipt.current) emailInput.current?.focus();
    previousReceipt.current = receipt;
  }, [receipt]);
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

  if (!receipt)
    return (
      <form onSubmit={(event) => void submit(event, "send")}>
        <FieldGroup>
          <Field data-invalid={error?.field === "email"}>
            <FieldLabel htmlFor="auth-email">邮箱地址</FieldLabel>
            <InputGroup>
              <InputGroupInput
                name="email"
                spellCheck={false}
                autoCapitalize="none"
                id="auth-email"
                ref={emailInput}
                type="email"
                autoComplete="email"
                required
                readOnly={!!pending}
                aria-invalid={error?.field === "email"}
                aria-describedby={error?.field === "email" ? "email-error" : undefined}
                value={email}
                placeholder="name@example.com"
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError(null);
                }}
              />
              <InputGroupAddon>
                <Mail aria-hidden />
              </InputGroupAddon>
            </InputGroup>
            {error?.field === "email" && <FieldError id="email-error">{error.message}</FieldError>}
          </Field>
          <Button type="submit" disabled={!!pending || !address}>
            {pending && <Spinner data-icon="inline-start" />}
            {pending ? "发送中…" : "获取验证码"}
          </Button>
        </FieldGroup>
      </form>
    );

  return (
    <form onSubmit={(event) => void submit(event, "verify")}>
      <FieldGroup>
        <Field data-invalid={error?.field === "code" || expired}>
          <FieldLabel htmlFor="auth-otp">6 位邮箱验证码</FieldLabel>
          <InputOTP
            id="auth-otp"
            ref={codeInput}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern={REGEXP_ONLY_DIGITS}
            value={code}
            required
            readOnly={!!pending || expired}
            aria-invalid={error?.field === "code" || expired}
            aria-describedby={error ? "otp-hint otp-error" : "otp-hint"}
            onChange={(value) => {
              setCode(value);
              setError(null);
            }}
          >
            <InputOTPGroup>
              {Array.from({ length: 6 }, (_, index) => (
                <InputOTPSlot index={index} key={index} />
              ))}
            </InputOTPGroup>
          </InputOTP>
          <FieldDescription id="otp-hint" className="break-all">
            {expired ? "验证码已过期，请重新发送。" : `验证码已发送至 ${receipt.email}`}
          </FieldDescription>
          {error && <FieldError id="otp-error">{error.message}</FieldError>}
        </Field>
        <Button type="submit" disabled={!!pending || !canVerify}>
          {pending === "verify" && <Spinner data-icon="inline-start" />}
          {pending === "verify" ? "验证中…" : "验证并继续"}
        </Button>
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!!pending}
            onClick={() => {
              setCode("");
              setError(null);
              onChangeEmail();
            }}
          >
            更换邮箱
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!!pending || seconds > 0}
            onClick={(event) => void submit(event, "send")}
          >
            {pending === "send" ? "发送中…" : seconds > 0 ? `${seconds} 秒后重发` : "重新发送"}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

const loginDescription = "登录后可跨设备续写和分享简历。首次验证自动注册。";
export function EmailLoginCard({ onAuthenticated }: Pick<EmailAuthDialogProps, "onAuthenticated">) {
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="justify-items-center gap-2 text-center">
        <BrandMark />
        <CardTitle role="heading" aria-level={1}>
          {delivery ? "验证邮箱" : "登录简序"}
        </CardTitle>
        {!delivery && <CardDescription>{loginDescription}</CardDescription>}
      </CardHeader>
      <CardContent>
        <VerificationForm
          delivery={delivery}
          onDelivery={setDelivery}
          onChangeEmail={() => setDelivery(null)}
          onAuthenticated={onAuthenticated}
        />
      </CardContent>
      {!delivery && (
        <CardFooter className="justify-center">
          <Button variant="link" asChild>
            <Link href="/">免登录制作简历</Link>
          </Button>
        </CardFooter>
      )}
    </Card>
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
      <DialogContent
        {...(delivery ? { "aria-describedby": undefined } : {})}
        onCloseAutoFocus={onCloseAutoFocus}
        className="sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle>{delivery ? "验证邮箱" : "邮箱验证登录"}</DialogTitle>
          {!delivery && <DialogDescription>{loginDescription}</DialogDescription>}
        </DialogHeader>
        {open && (
          <VerificationForm
            delivery={delivery}
            onDelivery={setDelivery}
            onChangeEmail={() => setDelivery(null)}
            onAuthenticated={(session) => {
              setDelivery(null);
              onAuthenticated(session);
              onOpenChange(false);
            }}
          />
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              取消
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
