"use client";

import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowLeftIcon, MailIcon, RefreshCwIcon } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp";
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

const loginDescription = "登录后可跨设备续写和分享简历，首次验证自动注册。";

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
  const isEmailInvalid = error?.field === "email";
  const isCodeInvalid = error?.field === "code" || expired;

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

  function handleChangeEmail() {
    setCode("");
    setError(null);
    onChangeEmail();
  }

  const header = (
    <DialogHeader className="items-center text-center">
      <div className="bg-muted flex size-10 items-center justify-center rounded-xl border">
        <BrandMark />
      </div>
      <DialogTitle>{receipt ? "验证邮箱" : "登录简序"}</DialogTitle>
      <DialogDescription className="break-all">
        {receipt ? (
          <>
            验证码已发送至 <span className="text-foreground font-medium">{receipt.email}</span>
          </>
        ) : (
          loginDescription
        )}
      </DialogDescription>
    </DialogHeader>
  );

  if (!receipt) {
    return (
      <form className="grid gap-4" onSubmit={(event) => void submit(event, "send")}>
        {header}
        <FieldGroup>
          <Field data-invalid={isEmailInvalid || undefined}>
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
                aria-invalid={isEmailInvalid || undefined}
                aria-describedby={isEmailInvalid ? "email-error" : undefined}
                value={email}
                placeholder="name@example.com"
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError(null);
                }}
              />
              <InputGroupAddon>
                <MailIcon aria-hidden />
              </InputGroupAddon>
            </InputGroup>
            {isEmailInvalid && <FieldError id="email-error">{error.message}</FieldError>}
          </Field>
        </FieldGroup>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              取消
            </Button>
          </DialogClose>
          <Button type="submit" disabled={!!pending || !address}>
            {pending && <Spinner data-icon="inline-start" />}
            {pending ? "发送中…" : "获取验证码"}
          </Button>
        </DialogFooter>
      </form>
    );
  }

  return (
    <form className="grid gap-4" onSubmit={(event) => void submit(event, "verify")}>
      {header}
      <FieldGroup>
        <Field
          data-invalid={isCodeInvalid || undefined}
          data-disabled={!!pending || expired || undefined}
        >
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="auth-otp">6 位邮箱验证码</FieldLabel>
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={!!pending || seconds > 0}
              onClick={(event) => void submit(event, "send")}
            >
              {pending === "send" ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <RefreshCwIcon data-icon="inline-start" />
              )}
              {pending === "send" ? "发送中…" : seconds > 0 ? `${seconds} 秒后重发` : "重新发送"}
            </Button>
          </div>
          <InputOTP
            id="auth-otp"
            ref={codeInput}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern={REGEXP_ONLY_DIGITS}
            value={code}
            required
            disabled={!!pending || expired}
            containerClassName="justify-center"
            aria-invalid={isCodeInvalid || undefined}
            aria-describedby={error ? "otp-hint otp-error" : "otp-hint"}
            onChange={(value) => {
              setCode(value);
              setError(null);
            }}
          >
            <InputOTPGroup className="*:data-[slot=input-otp-slot]:h-11 *:data-[slot=input-otp-slot]:w-10 *:data-[slot=input-otp-slot]:text-lg sm:*:data-[slot=input-otp-slot]:h-12 sm:*:data-[slot=input-otp-slot]:w-11 sm:*:data-[slot=input-otp-slot]:text-xl">
              {[0, 1, 2].map((index) => (
                <InputOTPSlot index={index} key={index} aria-invalid={isCodeInvalid || undefined} />
              ))}
            </InputOTPGroup>
            <InputOTPSeparator className="mx-1" />
            <InputOTPGroup className="*:data-[slot=input-otp-slot]:h-11 *:data-[slot=input-otp-slot]:w-10 *:data-[slot=input-otp-slot]:text-lg sm:*:data-[slot=input-otp-slot]:h-12 sm:*:data-[slot=input-otp-slot]:w-11 sm:*:data-[slot=input-otp-slot]:text-xl">
              {[3, 4, 5].map((index) => (
                <InputOTPSlot index={index} key={index} aria-invalid={isCodeInvalid || undefined} />
              ))}
            </InputOTPGroup>
          </InputOTP>
          {expired && !error ? (
            <FieldError id="otp-hint" className="text-center">
              验证码已过期，请点击上方重新发送。
            </FieldError>
          ) : (
            <FieldDescription id="otp-hint" className="text-center">
              输入邮件中的 6 位数字验证码，未收到可检查垃圾箱。
            </FieldDescription>
          )}
          {error && (
            <FieldError id="otp-error" className="text-center">
              {error.message}
            </FieldError>
          )}
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          disabled={!!pending}
          className="sm:mr-auto"
          onClick={handleChangeEmail}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          更换邮箱
        </Button>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            取消
          </Button>
        </DialogClose>
        <Button type="submit" disabled={!!pending || !canVerify}>
          {pending === "verify" && <Spinner data-icon="inline-start" />}
          {pending === "verify" ? "验证中…" : "验证并继续"}
        </Button>
      </DialogFooter>
    </form>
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
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="sm:max-w-sm">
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
      </DialogContent>
    </Dialog>
  );
}
