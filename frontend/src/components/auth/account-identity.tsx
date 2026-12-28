import type { ComponentProps } from "react";
import { FaGithub } from "react-icons/fa";
import { FcGoogle } from "react-icons/fc";
import { KeyRound, Shield, UserRound } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

export const loginProviders = [
  { key: "github", label: "GitHub", icon: FaGithub },
  { key: "google", label: "Google", icon: FcGoogle },
] as const;

export function AccountMeta({ user }: { user: Pick<API.ManagedUser, "provider" | "role"> }) {
  return (
    <span className="text-muted-foreground inline-flex flex-wrap items-center gap-1.5 text-xs font-normal">
      {user.provider && <ProviderLabel provider={user.provider} compact />}
      <RoleBadge role={user.role} />
    </span>
  );
}

export function accountName(user: API.AuthUserResponse) {
  return user.display_name || user.email.split("@")[0];
}

export function AccountIdentity({
  user,
  menu = false,
}: {
  user: API.AuthUserResponse;
  menu?: boolean;
}) {
  const name = accountName(user);
  return (
    <div className="flex min-w-0 items-center gap-3">
      <AccountAvatar email={user.email} name={name} size="lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span title={name} className="text-foreground truncate text-sm font-semibold">
          {name}
        </span>
        {menu ? (
          <>
            <span className="text-muted-foreground text-xs font-normal break-all">
              {user.email}
            </span>
            <AccountMeta user={user} />
          </>
        ) : (
          <span className="text-muted-foreground text-xs">
            <ProviderLabel provider={user.provider} compact /> 登录
          </span>
        )}
      </div>
    </div>
  );
}

export function AccountAvatar({
  email,
  name,
  ...props
}: { email: string; name?: string } & Pick<ComponentProps<typeof Avatar>, "size" | "className">) {
  return (
    <Avatar aria-hidden="true" {...props}>
      <AvatarFallback>{Array.from(name || email)[0]?.toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

export function ProviderLabel({
  provider,
  compact = false,
}: {
  provider: string;
  compact?: boolean;
}) {
  if (provider === "password")
    return compact ? (
      <>邮箱密码</>
    ) : (
      <span className="inline-flex items-center gap-2">
        <KeyRound aria-hidden />
        邮箱密码
      </span>
    );
  const entry = loginProviders.find((item) => item.key === provider);
  if (!entry) return <>未关联</>;
  const { icon: Icon, label } = entry;
  return compact ? (
    <>{label}</>
  ) : (
    <span className="inline-flex items-center gap-2">
      <Icon aria-hidden />
      {label}
    </span>
  );
}

export function RoleBadge({ role }: { role: API.AuthUserResponse["role"] }) {
  const isAdmin = role === "admin";
  const Icon = isAdmin ? Shield : UserRound;
  return (
    <Badge variant="outline">
      <Icon data-icon="inline-start" aria-hidden />
      {isAdmin ? "管理员" : "普通用户"}
    </Badge>
  );
}
