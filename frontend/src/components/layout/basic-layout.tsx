import type { ReactNode } from "react";
import Link from "next/link";
import { AccountMenu } from "@/components/auth/account-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand-mark";
import { MobileNavigation, SiteNavigation, SupportLinks } from "./site-navigation";
import { ThemeMenu } from "./theme-menu";

type LayoutMode = "site" | "share" | "editor" | "print";
type LayoutProps = {
  mode?: LayoutMode;
  children: ReactNode;
  currentPage?: "/" | "/resumes";
  accountBusy?: boolean;
  toolbar?: ReactNode;
  footer?: ReactNode;
  notice?: ReactNode;
  contentClassName?: string;
  flush?: boolean;
};

// The navbar, content and footer always align to the same page gutters.
function container(currentPage: LayoutProps["currentPage"]) {
  return currentPage === "/"
    ? "mx-auto w-full max-w-7xl"
    : "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10";
}

function BrandLink({ compact }: { compact: boolean }) {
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

function Navbar({ mode, toolbar, currentPage, accountBusy }: Omit<LayoutProps, "children">) {
  if (mode === "editor")
    return toolbar ? (
      <header
        data-slot="navbar"
        className="flex h-14 shrink-0 items-center gap-1 border-b px-2 min-[821px]:h-16 min-[821px]:gap-3 min-[821px]:px-4"
      >
        {toolbar}
      </header>
    ) : null;
  return (
    <header
      data-slot="navbar"
      id="page-top"
      tabIndex={-1}
      className="bg-background supports-backdrop-filter:bg-background/85 sticky top-0 z-20 backdrop-blur-xl"
    >
      <div className={cn(container(currentPage), "flex h-14 items-center gap-3 sm:h-16 sm:gap-6")}>
        <div className="mr-auto flex items-center gap-2 sm:gap-3">
          <BrandLink compact={mode !== "site"} />
          {mode === "share" && <Badge variant="secondary">只读</Badge>}
        </div>
        {mode === "site" && <SiteNavigation inResumes={currentPage === "/resumes"} />}
        <div className="flex shrink-0 items-center gap-2">
          <ThemeMenu />
          {mode === "share" ? toolbar : <AccountMenu disabled={accountBusy} />}
          {mode === "site" && <MobileNavigation />}
        </div>
      </div>
    </header>
  );
}

function Content({ mode, currentPage, children, contentClassName, flush }: LayoutProps) {
  return (
    <main
      id="main-content"
      data-slot="content"
      tabIndex={-1}
      className={cn(
        "min-w-0 outline-none",
        mode !== "print" && "flex min-h-0 w-full flex-1 flex-col",
        mode !== "editor" && mode !== "print" && container(currentPage),
        !flush && mode !== "editor" && mode !== "print" && "gap-6 py-6 md:gap-8 md:py-8",
        mode === "share" && "items-center",
        contentClassName
      )}
    >
      {children}
    </main>
  );
}

function Footer({
  mode,
  footer,
  currentPage,
}: Pick<LayoutProps, "mode" | "footer" | "currentPage">) {
  if (mode === "editor")
    return footer ? (
      <footer
        data-slot="footer"
        className="shrink-0 border-t px-3 pt-1 pb-[max(.375rem,env(safe-area-inset-bottom))]"
      >
        {footer}
      </footer>
    ) : null;
  return (
    <footer data-slot="footer" className="bg-background">
      <div
        className={cn(
          container(currentPage),
          "text-muted-foreground flex min-h-16 flex-wrap items-center justify-between gap-x-3 text-xs sm:min-h-20"
        )}
      >
        <span>简序 CVory</span>
        {mode === "site" ? (
          <SupportLinks />
        ) : (
          <Button asChild variant="ghost" size="sm">
            <a href="https://github.com/StephenQiu30/cvory">GitHub</a>
          </Button>
        )}
      </div>
    </footer>
  );
}

export function BasicLayout({ mode = "site", children, notice, ...props }: LayoutProps) {
  if (mode === "print")
    return (
      <Content mode={mode} contentClassName={props.contentClassName}>
        {children}
      </Content>
    );
  return (
    <div
      data-layout={mode}
      className={cn(
        "bg-background text-foreground flex min-w-0 flex-col",
        props.currentPage === "/" && "px-4 sm:px-6 lg:px-10",
        mode === "share" && "mx-auto w-full max-w-[92rem]",
        mode === "editor" ? "h-full min-h-0 flex-1 overflow-hidden" : "min-h-dvh"
      )}
    >
      <Button
        asChild
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
      >
        <a href="#main-content">跳到主要内容</a>
      </Button>
      <Navbar mode={mode} {...props} />
      {notice}
      <Content
        mode={mode}
        currentPage={props.currentPage}
        flush={props.flush}
        contentClassName={props.contentClassName}
      >
        {children}
      </Content>
      <Footer mode={mode} currentPage={props.currentPage} footer={props.footer} />
    </div>
  );
}
