import { BrandMark } from "./brand-mark";
import type { FocusEventHandler, ReactNode } from "react";
import { AccountMenu } from "@/components/auth/account-menu";
import { ThemeMenu } from "./theme-menu";
import { MobileNavigation, SiteNavigation } from "./site-navigation";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const container = "mx-auto w-full max-w-[92rem] px-4 sm:px-6 lg:px-10";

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

export function BrandLink({ compact = true }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="简序，返回首页"
      title="简序，返回首页"
      className="focus-visible:ring-ring flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2"
    >
      <BrandMark />
      <span className={cn("text-lg font-semibold tracking-tight", compact && "hidden sm:inline")}>
        简序
      </span>
    </Link>
  );
}

export function BasicLayout({
  currentPage,
  children,
  onFocusCapture,
  accountBusy = false,
  flush = false,
}: {
  readonly currentPage?: "/" | "/resumes";
  readonly accountBusy?: boolean;
  readonly flush?: boolean;
  readonly onFocusCapture?: FocusEventHandler<HTMLDivElement>;
  readonly children: ReactNode;
}) {
  return (
    <div
      onFocusCapture={onFocusCapture}
      className="bg-background text-foreground flex min-h-dvh min-w-0 flex-col"
    >
      <SkipToContent />
      <header id="page-top" tabIndex={-1} className="bg-background sticky top-0 z-20">
        <div
          className={cn(container, "flex h-14 items-center justify-between gap-3 sm:h-16 sm:gap-6")}
        >
          <BrandLink compact={false} />
          <SiteNavigation inResumes={currentPage === "/resumes"} />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <ThemeMenu />
            <AccountMenu disabled={accountBusy} />
            <MobileNavigation />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          container,
          "flex min-h-0 min-w-0 flex-1 flex-col outline-none",
          !flush && "gap-6 py-6 md:gap-8 md:py-8"
        )}
      >
        {children}
      </main>

      <footer className="bg-background">
        <div
          className={cn(
            container,
            "text-muted-foreground flex min-h-16 items-center justify-between gap-3 text-xs sm:min-h-20"
          )}
        >
          <span>简序 CVory</span>
          <Button asChild variant="ghost" size="sm">
            <a href="https://github.com/StephenQiu30/cvory">GitHub</a>
          </Button>
        </div>
      </footer>
    </div>
  );
}
