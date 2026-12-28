import Link from "next/link";
import type { ReactNode } from "react";
import { Files, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountIdentity } from "./account-identity";

const pages = [
  { href: "/resumes", title: "我的简历", icon: Files },
  { href: "/account", title: "我的账号", icon: UserRound },
] as const;

export function PersonalLayout({
  user,
  current,
  children,
}: {
  user?: API.AuthUserResponse;
  current: (typeof pages)[number]["href"];
  children: ReactNode;
}) {
  if (!user) return children;
  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-12">
      <aside className="flex min-w-0 flex-col gap-6 lg:pt-1">
        <div className="hidden min-w-0 lg:block">
          <AccountIdentity user={user} />
        </div>
        <nav aria-label="个人空间" className="flex gap-1 lg:flex-col">
          {pages.map(({ href, title, icon: Icon }) => (
            <Button
              key={href}
              variant={current === href ? "secondary" : "ghost"}
              asChild
              className="max-[821px]:min-h-11 max-lg:flex-1 lg:justify-start"
            >
              <Link href={href} aria-current={current === href ? "page" : undefined}>
                <Icon data-icon="inline-start" />
                {title}
              </Link>
            </Button>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
