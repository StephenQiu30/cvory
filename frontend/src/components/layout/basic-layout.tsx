import type { FocusEventHandler, ReactNode } from "react";
import Image from "next/image";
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
    <Button asChild variant="ghost" size="icon">
      <Link href="/" aria-label="简序，返回首页" title="简序，返回首页">
        <Image src="/brand/cvory-mark.svg" alt="" width={19} height={19} unoptimized />
      </Link>
    </Button>
  );
}

export function BasicLayout({
  currentPage,
  children,
  onFocusCapture,
  accountAction,
}: {
  readonly currentPage: BrowseRoute;
  readonly accountAction?: ReactNode;
  readonly onFocusCapture?: FocusEventHandler<HTMLDivElement>;
  readonly children: ReactNode;
}) {
  return (
    <div
      onFocusCapture={onFocusCapture}
      className={cn(
        "text-foreground flex min-h-dvh flex-col",
        accountAction ? "bg-muted/45" : "bg-background"
      )}
    >
      <SkipToContent />
      <header id="page-top" tabIndex={-1} className="bg-background">
        <nav
          aria-label="主导航"
          className="mx-auto flex h-14 w-full max-w-[1200px] items-center gap-4 px-4 md:h-16 md:gap-8 md:px-6"
        >
          <BrandLink />
          <ul className="flex min-w-0 items-center gap-1 sm:gap-2">
            {routes.map(({ href, label }) => (
              <li key={href}>
                <Button asChild variant={currentPage === href ? "secondary" : "ghost"}>
                  <Link
                    href={href === "/" ? "/#templates" : href}
                    aria-current={currentPage === href ? "page" : undefined}
                  >
                    {label}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
          {accountAction && <div className="ml-auto">{accountAction}</div>}
        </nav>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 py-6 outline-none md:gap-8 md:px-6",
          !accountAction && "md:py-10"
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
