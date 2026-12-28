"use client";

import { PageSection } from "@/components/layout/page-section";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isAxiosError } from "axios";
import FadeContent from "@/components/react-bits/FadeContent";
import { motion } from "@/components/motion/presets";
import { Separator } from "@/components/ui/separator";
import { Pencil, UserRound } from "lucide-react";
import { getMeApiAuthMeGet, updateProfile } from "@/api/auth";
import { LoginButton } from "./auth-dialog";
import { AccountAvatar, accountName, ProviderLabel, RoleBadge } from "./account-identity";
import { PageHeader, SectionHeading } from "@/components/layout/headings";
import { ThemePicker } from "@/components/layout/theme-menu";
import { FormDialog } from "@/components/shared/dialogs";
import { FieldInput } from "@/components/shared/form-controls";
import { EmptyState, LoadingState } from "@/components/shared/feedback";
import { ReloadAction, useToast } from "@/components/shared/notifications";
import { Field, FieldLabel, FieldDescription, FieldError } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import {
  getStoredAuthSession,
  getServerAuthSession,
  subscribeAuthSession,
  setStoredAuthSession,
} from "@/lib/auth-session";

export function AccountDetails() {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  if (!session)
    return (
      <EmptyState icon={UserRound} title="尚未登录账号">
        <LoginButton />
      </EmptyState>
    );
  return <Profile key={session.user.id} user={session.user} />;
}

function syncIdentity(user: API.AuthUserResponse) {
  const current = getStoredAuthSession();
  if (current?.user.id !== user.id) return;
  const previous = current.user;
  if (
    previous.display_name !== user.display_name ||
    previous.email !== user.email ||
    previous.role !== user.role ||
    previous.provider !== user.provider
  )
    setStoredAuthSession({ ...current, user });
}

function Profile({ user }: { user: API.AuthUserResponse }) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const owner = user.id;
  useEffect(() => {
    const controller = new AbortController();
    getMeApiAuthMeGet({ signal: controller.signal })
      .then((profile) => {
        if (controller.signal.aborted) return;
        if (profile.id !== owner) {
          setStatus("failed");
          return;
        }
        syncIdentity(profile);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("failed");
      });
    return () => controller.abort();
  }, [owner, attempt]);
  return (
    <PageSection aria-labelledby="account-title" data-nosnippet>
      <PageHeader id="account-title" title="我的账号" />
      {status === "loading" ? (
        <LoadingState label="正在读取账号" />
      ) : status === "failed" ? (
        <ReloadAction
          subject="账号信息"
          onRetry={() => {
            setStatus("loading");
            setAttempt((a) => a + 1);
          }}
        />
      ) : (
        <>
          <FadeContent {...motion.switch} className="flex min-w-0 flex-col gap-6">
            <div className="flex min-w-0 flex-wrap items-center gap-4">
              <AccountAvatar
                email={user.email}
                name={accountName(user)}
                className="size-14 [&_[data-slot=avatar-fallback]]:text-xl"
              />
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                <SectionHeading className="max-w-full break-all">
                  {accountName(user)}
                </SectionHeading>
                <RoleBadge role={user.role} />
              </div>
              <Button
                ref={trigger}
                variant="outline"
                className="mobile-control max-[420px]:w-full"
                onClick={() => setEditing(true)}
              >
                <Pencil data-icon="inline-start" />
                编辑资料
              </Button>
            </div>
            <SettingsSection heading="登录信息">
              <dl className="grid items-center gap-x-8 gap-y-2 text-sm sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-y-4">
                <dt className="text-muted-foreground">账号邮箱</dt>
                <dd className="break-all">{user.email}</dd>
                <dt className="text-muted-foreground">登录方式</dt>
                <dd className="flex [&_svg]:size-4">
                  <ProviderLabel provider={user.provider} />
                </dd>
              </dl>
            </SettingsSection>
          </FadeContent>
          {editing && (
            <EditProfile
              user={user}
              close={() => setEditing(false)}
              restore={() => trigger.current?.focus({ preventScroll: true })}
            />
          )}
        </>
      )}
      <SettingsSection heading="外观主题">
        <ThemePicker />
      </SettingsSection>
    </PageSection>
  );
}

function SettingsSection({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <Separator />
      <SectionHeading>{heading}</SectionHeading>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function EditProfile({
  user,
  close,
  restore,
}: {
  user: API.AuthUserResponse;
  close: () => void;
  restore: () => void;
}) {
  const [value, setValue] = useState(user.display_name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  const name = value.trim();
  async function save() {
    if (busy || getStoredAuthSession()?.user.id !== user.id) return;
    setBusy(true);
    setError("");
    try {
      const profile = await updateProfile({ display_name: name });
      if (profile.id !== user.id || getStoredAuthSession()?.user.id !== user.id) return;
      syncIdentity(profile);
      close();
      toast.success("个人资料已更新");
    } catch (err) {
      setError(
        isAxiosError(err) && err.response?.status === 422
          ? "请使用 32 个字符以内的单行名称。"
          : "资料未能保存，请重试。"
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <FormDialog
      title="编辑资料"
      description="显示名称仅用于账号，不会修改简历中的姓名。"
      busy={busy}
      disabled={name === (user.display_name ?? "")}
      onDismiss={close}
      onSubmit={() => void save()}
      submitLabel="保存修改"
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        restore();
      }}
    >
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="profile-name">显示名称</FieldLabel>
        <div className="flex items-center gap-3">
          <AccountAvatar email={user.email} name={name} size="lg" />
          <FieldInput
            id="profile-name"
            autoFocus
            autoComplete="nickname"
            disabled={busy}
            placeholder={user.email.split("@")[0]}
            maxLength={32}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError("");
            }}
            aria-invalid={!!error}
            aria-describedby={error ? "profile-error" : "profile-help"}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault();
            }}
          />
        </div>
        <FieldDescription id="profile-help">最多 32 个字符，留空恢复默认名称。</FieldDescription>
        {error && (
          <FieldError id="profile-error" role="alert">
            {error}
          </FieldError>
        )}
      </Field>
    </FormDialog>
  );
}
