import { Files, LayoutTemplate } from "lucide-react";
import { BrandMark } from "./brand-mark";
import type { FocusEventHandler, ReactNode } from "react";
import { AccountMenu } from "@/components/auth/account-menu";
import { ThemeMenu } from "./theme-menu";
import {
  NavigationMenu,
  NavigationMenuList,
  NavigationMenuItem,
  NavigationMenuLink,
} from "@/components/ui/navigation-menu";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const routes = [
  { href: "/", label: "模板库", icon: LayoutTemplate },
  { href: "/resumes", label: "我的简历", icon: Files },
] as const;

type BrowseRoute = (typeof routes)[number]["href"];

export function SkipToContent() {
  return (
    <Button
      asChild
      className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
    >
      <a href="#main-content">跳到主要内容</a>
    </Button>
  );
}

export function BrandLink() {
  return (
    <Button asChild variant="ghost" size="sm">
      <Link href="/" aria-label="简序，返回首页" title="简序，返回首页">
        <BrandMark />
        <span className="hidden text-lg font-semibold sm:inline">简序</span>
      </Link>
    </Button>
  );
}

export function BasicLayout({
  currentPage,
  children,
  onFocusCapture,
  accountBusy = false,
  loginReturnTo,
  muted = false,
}: {
  readonly currentPage?: BrowseRoute;
  readonly accountBusy?: boolean;
  readonly loginReturnTo?: string;
  readonly muted?: boolean;
  readonly onFocusCapture?: FocusEventHandler<HTMLDivElement>;
  readonly children: ReactNode;
}) {
  return (
    <div
      onFocusCapture={onFocusCapture}
      className={cn(
        "text-foreground flex min-h-dvh flex-col",
        muted ? "bg-muted/45" : "bg-background"
      )}
    >
      <SkipToContent />
      <header id="page-top" tabIndex={-1} className="bg-background sticky top-0 z-20">
        <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center gap-0 px-2 sm:gap-6 md:h-16 md:px-6">
          <BrandLink />
          <NavigationMenu aria-label="主导航" viewport={false}>
            <NavigationMenuList>
              {routes.map(({ href, label, icon: Icon }) => (
                <NavigationMenuItem key={href}>
                  <NavigationMenuLink active={currentPage === href} asChild>
                    <Link aria-current={currentPage === href ? "page" : undefined} href={href}>
                      <Icon className="hidden sm:block" aria-hidden />
                      {label}
                    </Link>
                  </NavigationMenuLink>
                </NavigationMenuItem>
              ))}
            </NavigationMenuList>
          </NavigationMenu>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <ThemeMenu />
            <AccountMenu disabled={accountBusy} returnTo={loginReturnTo} />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 py-6 outline-none md:gap-8 md:px-6",
          !muted && "md:py-7"
        )}
      >
        {children}
      </main>

      <footer className="bg-background">
        <div className="text-muted-foreground mx-auto flex min-h-[52px] w-full max-w-[1200px] items-center justify-between gap-3 px-4 text-xs md:min-h-14 md:px-6">
          <span>简序 CVory</span>
          <Button asChild variant="ghost" size="sm">
            <a href="https://github.com/StephenQiu30/cvory">GitHub</a>
          </Button>
        </div>
      </footer>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  readonly title: string;
  readonly description: string;
  readonly action?: ReactNode;
}) {
  return (
    <header className="flex flex-col items-start gap-3 md:flex-row md:items-center md:justify-between md:gap-5">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h1 className="text-xl leading-[30px] font-bold md:text-2xl md:leading-[34px]">{title}</h1>
        <p className="text-muted-foreground text-sm leading-[23px]">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
