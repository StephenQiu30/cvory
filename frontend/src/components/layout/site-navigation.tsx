"use client";

import { drafts, examples, library } from "./navigation-config";
import { IconButton } from "@/components/shared/icon-button";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowRight, ChevronDown, Menu } from "lucide-react";
import { TemplateChoice } from "@/components/templates/template-choice";
import { ActionMenuContent } from "@/components/shared/action-menu";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  FEATURED_TEMPLATE_COUNT,
  RESUME_TEMPLATE_PRESETS as templates,
} from "@/lib/templates/presets";
import { useScreenLayout } from "./use-screen-layout";

const navItem = buttonVariants({
  variant: "ghost",
  size: "lg",
  className: "transition-colors aria-[current]:bg-muted",
});
const TemplateSection = createContext(false);

export function NavigationState({ children }: { children: ReactNode }) {
  const layout = useScreenLayout();
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (pathname !== "/") return;
    const section = document.getElementById("templates");
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: `-${layout === "mobile" ? 56 : 64}px 0px -50px 0px`,
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, [pathname, layout]);
  const active = pathname.startsWith("/templates/") || (pathname === "/" && visible);
  return <TemplateSection value={active}>{children}</TemplateSection>;
}

function useHomeLinks() {
  const home = usePathname() === "/" ? "" : "/";
  return {
    guides: { label: "制作指南", href: home + "#guides" },
    questions: { label: "常见问题", href: home + "#faq" },
  };
}

// Keep in-page jumps out of the route cache. A deep link can already have a fragment.
function selectSection(href: string, event: { preventDefault(): void }) {
  const url = new URL(href, window.location.href);
  const heading = document.getElementById(`${url.hash.slice(1)}-heading`);
  if (!heading || url.pathname !== window.location.pathname) return null;
  event.preventDefault();
  if (
    url.searchParams.has("templates") &&
    new URLSearchParams(location.search).get("example") === "graduate"
  ) {
    url.searchParams.set("example", "graduate");
  }
  if (url.href !== window.location.href) window.history.pushState(null, "", url);
  return heading;
}

function revealSection(heading: HTMLElement | null) {
  if (!heading) return;
  heading.focus({ preventScroll: true });
  heading.closest("section")?.scrollIntoView({ block: "start" });
}

function useDestination() {
  const search = use(TemplateChoice)?.params.toString();
  const rendered = useRef(search);
  const destination = useRef<{ heading: HTMLElement; closed: boolean } | null>(null);

  // The example changes the height above the gallery. The menu may close before
  // or after that render, especially when reduced motion disables its animation.
  function revealWhenReady() {
    const pending = destination.current;
    if (!pending?.closed || rendered.current !== new URLSearchParams(location.search).toString())
      return;
    destination.current = null;
    const { heading } = pending;
    if (
      document.activeElement === document.body &&
      heading.id === `${location.hash.slice(1)}-heading`
    ) {
      revealSection(heading);
    }
  }

  useLayoutEffect(() => {
    rendered.current = search;
    revealWhenReady();
  }, [search]);

  return {
    go(href: string, event: { preventDefault(): void }) {
      const heading = selectSection(href, event);
      destination.current = heading && { heading, closed: false };
    },
    onCloseAutoFocus(event: Event) {
      if (!destination.current) return;
      event.preventDefault();
      destination.current.closed = true;
      revealWhenReady();
    },
  };
}

function TemplateLinks() {
  const tryTemplate = use(TemplateChoice)?.tryTemplate;
  const example = useSearchParams().get("example") === "graduate" ? "?example=graduate" : "";
  return (
    <DropdownMenuGroup>
      {templates.slice(0, FEATURED_TEMPLATE_COUNT).map(({ id, name, scenario }) => {
        const description = (
          <span className="text-muted-foreground ml-auto text-xs">{scenario.split(" · ")[0]}</span>
        );
        return tryTemplate ? (
          <DropdownMenuItem key={id} onSelect={() => tryTemplate(id)}>
            试排{name}
            {description}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem key={id} asChild>
            <Link href={"/templates/" + id + example}>
              {name}
              {description}
            </Link>
          </DropdownMenuItem>
        );
      })}
    </DropdownMenuGroup>
  );
}

function SectionMenu({
  label,
  children,
  onCloseAutoFocus,
}: {
  label: string;
  children: ReactNode;
  onCloseAutoFocus: (event: Event) => void;
}) {
  // Keep the menu inside its navigation landmark when Radix opens the portal.
  const active = use(TemplateSection);
  const [container, setContainer] = useState<HTMLLIElement | null>(null);
  return (
    <NavigationMenuItem ref={setContainer}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="lg"
            className={navItem}
            aria-current={active ? "location" : undefined}
          >
            {label}
            <ChevronDown data-icon="inline-end" />
          </Button>
        </DropdownMenuTrigger>
        <ActionMenuContent
          container={container}
          align="start"
          className="w-56"
          onCloseAutoFocus={onCloseAutoFocus}
        >
          {children}
        </ActionMenuContent>
      </DropdownMenu>
    </NavigationMenuItem>
  );
}

export function SiteNavigation() {
  const inResumes = usePathname() === drafts.href;
  const { go, onCloseAutoFocus } = useDestination();
  const inTemplates = use(TemplateSection);
  return (
    <NavigationMenu aria-label="主导航" className="hidden min-[821px]:flex">
      <NavigationMenuList className="gap-1">
        <SectionMenu label="简历模板" onCloseAutoFocus={onCloseAutoFocus}>
          <TemplateLinks />
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem asChild>
              <Link
                aria-current={inTemplates ? "location" : undefined}
                href={library.href}
                onNavigate={(event) => go(library.href, event)}
              >
                {library.label}
                <ArrowRight aria-hidden className="ml-auto" />
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {examples.map(({ href, label, icon: Icon }) => (
              <DropdownMenuItem key={href} asChild>
                <Link href={href} onNavigate={(event) => go(href, event)}>
                  <Icon aria-hidden />
                  {label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </SectionMenu>
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navItem} active={inResumes}>
            <Link href={drafts.href}>{drafts.label}</Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}

export function MobileNavigation() {
  const { go, onCloseAutoFocus } = useDestination();
  const inTemplates = use(TemplateSection);
  const pathname = usePathname();
  const layout = useScreenLayout();
  if (layout !== "mobile") return null;

  return (
    <Sheet>
      <SheetTrigger asChild>
        <IconButton size="icon-lg" className="size-11 min-[821px]:hidden" label="打开导航">
          <Menu />
        </IconButton>
      </SheetTrigger>
      <SheetContent
        side="top"
        className="max-h-dvh overflow-y-auto"
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader>
          <SheetTitle>简序</SheetTitle>
        </SheetHeader>
        <nav aria-label="主导航" className="flex flex-col gap-1 px-4 pb-6">
          {[drafts, library, ...examples].map(({ href, label }) => (
            <SheetClose asChild key={href}>
              <Button
                asChild
                variant="ghost"
                size="lg"
                className="aria-[current]:bg-muted min-h-11 justify-between"
              >
                <Link
                  href={href}
                  aria-current={
                    href === pathname
                      ? "page"
                      : href === library.href && inTemplates
                        ? "location"
                        : undefined
                  }
                  onNavigate={(event) => go(href, event)}
                >
                  {href.includes("example=") ? `${label}示例` : label}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </SheetClose>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function RepositoryLink() {
  return (
    <Button asChild variant="ghost" size="sm" className="mobile-control">
      <a href="https://github.com/StephenQiu30/cvory">GitHub</a>
    </Button>
  );
}

export function SupportLinks() {
  const { guides, questions } = useHomeLinks();
  return (
    <nav aria-label="制作帮助" className="flex flex-wrap items-center">
      {[guides, questions].map(({ label, href }) => (
        <Button asChild key={href} variant="ghost" size="sm" className="mobile-control">
          <Link href={href} onNavigate={(event) => revealSection(selectSection(href, event))}>
            {label}
          </Link>
        </Button>
      ))}
      <RepositoryLink />
    </nav>
  );
}
