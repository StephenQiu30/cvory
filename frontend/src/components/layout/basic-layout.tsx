import { ResumeImportDialog } from "@/components/templates/resume-import-dialog";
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
  { href: "/", label: "模板库" },
  { href: "/resumes", label: "我的简历" },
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
  muted = false,
  fullBleed = false,
}: {
  readonly currentPage?: BrowseRoute;
  readonly accountBusy?: boolean;
  readonly muted?: boolean;
  readonly fullBleed?: boolean;
  readonly onFocusCapture?: FocusEventHandler<HTMLDivElement>;
  readonly children: ReactNode;
}) {
  return (
    <div
      onFocusCapture={onFocusCapture}
      className={cn(
        "text-foreground flex min-h-dvh flex-col",
        muted ? "bg-muted/50" : "bg-background"
      )}
    >
      <SkipToContent />
      <header id="page-top" tabIndex={-1} className="bg-background sticky top-0 z-20">
        <div className="mx-auto flex h-14 w-full max-w-[86rem] items-center gap-1 px-2 sm:h-16 sm:gap-6 sm:px-8">
          <BrandLink />
          <NavigationMenu aria-label="主导航" viewport={false}>
            <NavigationMenuList>
              {routes.map(({ href, label }) => (
                <NavigationMenuItem key={href}>
                  <NavigationMenuLink active={currentPage === href} asChild>
                    <Link aria-current={currentPage === href ? "page" : undefined} href={href}>
                      {label}
                    </Link>
                  </NavigationMenuLink>
                </NavigationMenuItem>
              ))}
            </NavigationMenuList>
          </NavigationMenu>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            {currentPage === "/" && (
              <div className="hidden sm:block">
                <ResumeImportDialog disabled={false} prominent />
              </div>
            )}
            <ThemeMenu />
            <AccountMenu disabled={accountBusy} />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "flex w-full flex-1 flex-col outline-none",
          !fullBleed && "mx-auto max-w-7xl gap-6 px-4 py-6 md:gap-8 md:px-6 md:py-8"
        )}
      >
        {children}
      </main>

      <footer className="bg-background border-t">
        <div className="text-muted-foreground mx-auto flex min-h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 text-xs sm:px-6">
          <span>简序 CVory</span>
          <Button asChild variant="ghost" size="sm">
            <a href="https://github.com/StephenQiu30/cvory">GitHub</a>
          </Button>
        </div>
      </footer>
    </div>
  );
}
