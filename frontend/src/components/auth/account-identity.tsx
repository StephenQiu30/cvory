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

export function AccountAvatar({
  email,
  ...props
}: { email: string } & Pick<ComponentProps<typeof Avatar>, "size" | "className">) {
  return (
    <Avatar {...props}>
      <AvatarFallback>{email.slice(0, 1).toUpperCase()}</AvatarFallback>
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
