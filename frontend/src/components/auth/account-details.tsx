"use client";
import { useSession, useAccount, syncIdentity, getLoginUser } from "@/lib/client-state";

import { PageSection } from "@/components/layout/page-section";
import { useRef, useState } from "react";
import { isAxiosError } from "axios";

import { RecentResumes } from "./recent-resumes";
import { Pencil, UserRound } from "lucide-react";
import { updateProfile } from "@/api/auth";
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
import { getStoredAuthSession } from "@/lib/auth-session";

export function AccountDetails() {
  const session = useSession();
  if (session === undefined) return <LoadingState label="正在读取账号" />;
  if (!session)
    return (
      <EmptyState icon={UserRound} title="尚未登录账号">
        <LoginButton />
      </EmptyState>
    );
  return <Profile key={session.user.id} user={session.user} />;
}

function Profile({ user }: { user: API.AuthUserResponse }) {
  const status = useAccount((state) => state.verification);
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <PageSection className="gap-8" aria-labelledby="account-title" data-nosnippet>
      <PageHeader id="account-title" title="我的账号" />
      {status === "failed" && (
        <ReloadAction subject="账号信息" onRetry={() => void getLoginUser()} />
      )}
      <section aria-label="个人资料">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <AccountAvatar
            email={user.email}
            name={accountName(user)}
            className="size-16 [&_[data-slot=avatar-fallback]]:text-xl"
          />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
            <SectionHeading size="display" className="max-w-full break-all">
              {accountName(user)}
            </SectionHeading>
            <RoleBadge role={user.role} />
          </div>
          <Button
            ref={trigger}
            variant="secondary"
            className="mobile-control max-[420px]:w-full"
            onClick={() => setEditing(true)}
          >
            <Pencil data-icon="inline-start" />
            编辑资料
          </Button>
        </div>
      </section>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] lg:gap-16">
        <RecentResumes owner={user.id} />
        <div className="flex min-w-0 flex-col gap-6">
          <SettingsSection heading="登录信息">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-4 text-sm">
              <dt className="text-muted-foreground">账号邮箱</dt>
              <dd className="break-all">{user.email}</dd>
              <dt className="text-muted-foreground">登录方式</dt>
              <dd className="flex [&_svg]:size-4">
                <ProviderLabel provider={user.provider} />
              </dd>
            </dl>
          </SettingsSection>

          {editing && (
            <EditProfile
              user={user}
              close={() => setEditing(false)}
              restore={() => trigger.current?.focus({ preventScroll: true })}
            />
          )}

          <SettingsSection heading="外观主题">
            <ThemePicker />
          </SettingsSection>
        </div>
      </div>
    </PageSection>
  );
}

function SettingsSection({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <section className="grid min-w-0 gap-4">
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
