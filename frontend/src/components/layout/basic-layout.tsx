import { Text } from "@/components/ui/typeset";
import type { ReactNode } from "react";
import Link from "next/link";
import { AccountMenu } from "@/components/auth/account-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SiteBrand } from "./brand-mark";
import { SiteAssistant } from "@/components/assistant/site-assistant";
import {
  NavigationState,
  MobileNavigation,
  SiteNavigation,
  RepositoryLink,
} from "./site-navigation";
import { SiteFooter } from "./site-footer";
import { ThemeMenu } from "./theme-menu";

type LayoutMode = "site" | "share" | "editor" | "print";
type LayoutProps = {
  mode?: LayoutMode;
  children: ReactNode;
  accountBusy?: boolean;
  toolbar?: ReactNode;
  footer?: ReactNode;
  notice?: ReactNode;
  contentClassName?: string;
  flush?: boolean;
};

// The navbar, content and footer always align to the same page gutters.
const container =
  "mx-auto w-[calc(100%-2rem)] max-w-7xl sm:w-[calc(100%-3rem)] lg:w-[calc(100%-5rem)]";

function BrandLink({ compact }: { compact: boolean }) {
  return (
    <Link
      href="/"
      aria-label="简序，返回首页"
      title="简序，返回首页"
      className="focus-visible:ring-ring flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2"
    >
      <SiteBrand compact={compact} />
    </Link>
  );
}

function Navbar({ mode, toolbar, accountBusy }: Omit<LayoutProps, "children">) {
  if (mode === "editor")
    return toolbar ? (
      <header
        data-slot="navbar"
        className="bg-background flex h-14 w-full shrink-0 items-center gap-1 px-2 max-[820px]:border-b min-[821px]:gap-3 min-[821px]:px-4 xl:px-5"
      >
        <div className="mx-auto flex w-full max-w-[112rem] items-center gap-1 min-[821px]:gap-2">
          {toolbar}
        </div>
      </header>
    ) : null;
  return (
    <NavigationState>
      <header
        data-slot="navbar"
        id="page-top"
        tabIndex={-1}
        className="bg-background sticky top-0 z-20 h-(--navbar-height) shrink-0"
      >
        <div className={cn(container, "flex h-full items-center gap-2 min-[821px]:gap-4")}>
          <div className="mr-auto flex items-center gap-2 sm:gap-3">
            <BrandLink compact={mode !== "site"} />
            {mode === "share" && <Badge variant="secondary">只读</Badge>}
          </div>
          {mode === "site" && <SiteNavigation />}
          <div className="flex shrink-0 items-center gap-2">
            <ThemeMenu />
            {mode === "share" ? (
              toolbar
            ) : (
              <div className="flex w-13 justify-center">
                <AccountMenu disabled={accountBusy} />
              </div>
            )}
            {mode === "site" && <MobileNavigation />}
          </div>
        </div>
      </header>
    </NavigationState>
  );
}

function Content({ mode, children, contentClassName, flush }: LayoutProps) {
  return (
    <main
      id="main-content"
      data-slot="content"
      tabIndex={-1}
      className={cn(
        "min-w-0 outline-none",
        mode !== "print" && "flex min-h-0 w-full flex-1 flex-col",
        mode === "site" && "min-h-[calc(100dvh-var(--navbar-height))] flex-auto",
        mode !== "editor" && mode !== "print" && container,
        !flush && mode !== "editor" && mode !== "print" && "gap-6 py-6 md:gap-8 md:py-8",
        mode === "share" && "items-center",
        contentClassName
      )}
    >
      {children}
    </main>
  );
}

function Footer({ mode, footer }: Pick<LayoutProps, "mode" | "footer">) {
  if (mode === "editor")
    return footer ? (
      <footer
        data-slot="footer"
        className="shrink-0 border-t px-3 pt-1 pb-[max(.375rem,env(safe-area-inset-bottom))]"
      >
        {footer}
      </footer>
    ) : null;
  if (mode === "site") return <SiteFooter className={container} />;
  return (
    <footer data-slot="footer" className="bg-background">
      <div
        className={cn(
          container,
          "text-muted-foreground flex min-h-16 flex-wrap items-center justify-between gap-x-3 text-xs sm:min-h-20"
        )}
      >
        <Text as="span">简序 CVory</Text>
        <RepositoryLink />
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
        mode === "editor"
          ? "h-full min-h-0 flex-1 overflow-hidden"
          : "min-h-dvh [--navbar-height:3.5rem] min-[821px]:[--navbar-height:4rem]"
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
      <Content mode={mode} flush={props.flush} contentClassName={props.contentClassName}>
        {children}
      </Content>
      <Footer mode={mode} footer={props.footer} />
      {mode === "site" && <SiteAssistant />}
    </div>
  );
}
