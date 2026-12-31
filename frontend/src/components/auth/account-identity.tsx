import { Text } from "@/components/ui/typeset";
import type { ComponentProps } from "react";
import { FaGithub } from "react-icons/fa";
import { FcGoogle } from "react-icons/fc";
import { KeyRound, Shield, UserRound } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

export const loginProviders = [
  { key: "github", label: "GitHub", icon: FaGithub },
  { key: "google", label: "Google", icon: FcGoogle },
] as const;

export function AccountMeta({ user }: { user: Pick<API.ManagedUser, "provider" | "role"> }) {
  return (
    <Text
      as="span"
      muted
      size="xs"
      className="inline-flex flex-wrap items-center gap-1.5 font-normal"
    >
      {user.provider && <ProviderLabel provider={user.provider} compact />}
      <RoleBadge role={user.role} />
    </Text>
  );
}

export function accountName(user: API.AuthUserResponse) {
  return user.display_name || user.email.split("@")[0];
}

export function AccountIdentity({ user }: { user: API.AuthUserResponse }) {
  const name = accountName(user);
  return (
    <div className="flex min-w-0 items-center gap-3">
      <AccountAvatar src={user.avatar_url} email={user.email} name={name} size="lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Text as="span" title={name} size="sm" className="text-foreground truncate font-semibold">
          {name}
        </Text>
        <Text as="span" muted size="xs" className="font-normal break-all">
          {user.email}
        </Text>
        <AccountMeta user={user} />
      </div>
    </div>
  );
}

export function AccountAvatar({
  email,
  src,
  name,
  ...props
}: { email: string; src?: string; name?: string } & Pick<
  ComponentProps<typeof Avatar>,
  "size" | "className"
>) {
  return (
    <Avatar aria-hidden="true" {...props}>
      {src && <AvatarImage src={src} alt="" />}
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
      <Text as="span" className="inline-flex items-center gap-2">
        <KeyRound aria-hidden />
        邮箱密码
      </Text>
    );
  const entry = loginProviders.find((item) => item.key === provider);
  if (!entry) return <>未关联</>;
  const { icon: Icon, label } = entry;
  return compact ? (
    <>{label}</>
  ) : (
    <Text as="span" className="inline-flex items-center gap-2">
      <Icon aria-hidden />
      {label}
    </Text>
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
