"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { loginPassword, registerPassword } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { FieldInput } from "@/components/shared/form-controls";
import { PendingButton } from "@/components/shared/pending-button";
import { useToast } from "@/components/shared/notifications";
import type { AuthSession } from "@/lib/auth-session";

export function PasswordForm({
  mode,
  onModeChange,
  disabled,
  onBusyChange,
  onAuthenticated,
}: {
  mode: "login" | "register";
  onModeChange: (mode: "login" | "register") => void;
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onAuthenticated: (session: AuthSession) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const toast = useToast();
  useEffect(() => () => active.current?.abort(), []);

  function switchMode() {
    onModeChange(mode === "login" ? "register" : "login");
    setPassword("");
    setConfirmation("");
    setMismatch(false);
    toast.dismiss();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || disabled) return;
    if (mode === "register" && password !== confirmation) {
      setMismatch(true);
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    onBusyChange(true);
    toast.dismiss();
    try {
      const action = mode === "login" ? loginPassword : registerPassword;
      const session = await action(
        { email: email.trim(), password },
        { signal: controller.signal }
      );
      if (!controller.signal.aborted) onAuthenticated(session);
    } catch (error) {
      if (controller.signal.aborted) return;
      const status = isAxiosError(error) ? error.response?.status : undefined;
      const detail = isAxiosError(error) ? error.response?.data?.detail : undefined;
      if (status === 401) toast.error("登录失败", "邮箱或密码错误，或账号已停用。");
      else if (status === 409) toast.error("无法创建账号", "请使用原登录方式或更换邮箱。");
      else if (status === 429) toast.error("请求频繁", "请稍后再试。");
      else if (status === 503 && detail === "新用户注册已暂停")
        toast.error("注册已暂停", "已有账号仍可登录。");
      else toast.error("操作未完成", "请稍后重试。");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
        onBusyChange(false);
      }
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup className="gap-3">
        <Field>
          <FieldLabel htmlFor="auth-email">邮箱</FieldLabel>
          <FieldInput
            id="auth-email"
            type="email"
            autoComplete="username"
            maxLength={254}
            required
            disabled={disabled || busy}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="auth-password">密码</FieldLabel>
          <FieldInput
            id="auth-password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={12}
            maxLength={128}
            required
            disabled={disabled || busy}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {mode === "register" && (
            <span className="text-muted-foreground text-xs">至少 12 个字符</span>
          )}
        </Field>
        {mode === "register" && (
          <Field data-invalid={mismatch}>
            <FieldLabel htmlFor="auth-confirm">确认密码</FieldLabel>
            <FieldInput
              id="auth-confirm"
              type="password"
              autoComplete="new-password"
              maxLength={128}
              required
              disabled={disabled || busy}
              aria-invalid={mismatch}
              aria-describedby={mismatch ? "auth-confirm-error" : undefined}
              value={confirmation}
              onChange={(event) => {
                setConfirmation(event.target.value);
                setMismatch(false);
              }}
            />
            {mismatch && <FieldError id="auth-confirm-error">两次密码不一致</FieldError>}
          </Field>
        )}
        {mode === "register" && (
          <span className="text-muted-foreground text-xs">邮箱不验证，暂不支持找回密码。</span>
        )}
      </FieldGroup>
      <PendingButton type="submit" size="lg" busy={busy} disabled={disabled}>
        {mode === "login" ? "登录" : "注册并登录"}
      </PendingButton>
      <div className="text-muted-foreground flex items-center justify-center gap-1 text-sm">
        {mode === "login" ? "还没有账号？" : "已有账号？"}
        <Button
          type="button"
          variant="link"
          className="h-auto p-0"
          disabled={disabled || busy}
          onClick={switchMode}
        >
          {mode === "login" ? "注册账号" : "返回登录"}
        </Button>
      </div>
    </form>
  );
}
