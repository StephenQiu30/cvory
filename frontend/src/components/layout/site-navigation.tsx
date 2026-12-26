"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef } from "react";
import { ArrowRight, BriefcaseBusiness, GraduationCap, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { RESUME_TEMPLATE_PRESETS as templates } from "@/lib/templates/presets";
import { useScreenLayout } from "./use-screen-layout";

const examples = [
  { label: "职场人士", href: "/?example=career#templates", icon: BriefcaseBusiness },
  { label: "应届毕业生", href: "/?example=graduate#templates", icon: GraduationCap },
];

const drafts = { label: "我的简历", href: "/resumes" };

function useHomeLinks() {
  const home = usePathname() === "/" ? "" : "/";
  return {
    library: { label: "全部模板", href: home + "#templates" },
    questions: { label: "常见问题", href: home + "#faq" },
  };
}

// Keep in-page jumps out of the route cache. A deep link can already have a fragment.
function visitSection(href: string, event: { preventDefault(): void }) {
  const url = new URL(href, window.location.href);
  const section = url.hash && document.getElementById(url.hash.slice(1));
  if (!section || url.pathname !== window.location.pathname) return;
  event.preventDefault();
  if (url.href !== window.location.href) window.history.pushState(null, "", url);
  section.focus({ preventScroll: true });
  section.scrollIntoView({ block: "start" });
}

function TemplateLinks() {
  const { library } = useHomeLinks();
  const example = useSearchParams().get("example") === "graduate" ? "graduate" : "career";
  return (
    <ul className="grid w-[30rem] grid-cols-2 gap-1 p-2">
      {templates.map(({ id, name, scenario }) => (
        <li key={id}>
          <NavigationMenuLink asChild className="flex-col items-start gap-1">
            <Link href={`/templates/${id}?example=${example}`}>
              <span className="font-medium">{name}</span>
              <span className="text-muted-foreground text-xs">{scenario}</span>
            </Link>
          </NavigationMenuLink>
        </li>
      ))}
      <li className="col-span-full">
        <NavigationMenuLink asChild>
          <Link href={library.href} onNavigate={(event) => visitSection(library.href, event)}>
            {library.label}
            <ArrowRight aria-hidden />
          </Link>
        </NavigationMenuLink>
      </li>
    </ul>
  );
}

export function SiteNavigation({ inResumes }: { inResumes: boolean }) {
  const { questions } = useHomeLinks();
  return (
    <NavigationMenu aria-label="主导航" className="hidden min-[821px]:flex">
      <NavigationMenuList>
        <NavigationMenuItem>
          <NavigationMenuTrigger>简历模板</NavigationMenuTrigger>
          <NavigationMenuContent>
            <TemplateLinks />
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuTrigger>简历示例</NavigationMenuTrigger>
          <NavigationMenuContent>
            <ul className="grid w-56 gap-1 p-2">
              {examples.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <NavigationMenuLink asChild>
                    <Link href={href} onNavigate={(event) => visitSection(href, event)}>
                      <Icon aria-hidden />
                      {label}
                    </Link>
                  </NavigationMenuLink>
                </li>
              ))}
            </ul>
          </NavigationMenuContent>
        </NavigationMenuItem>
        {[questions, drafts].map(({ href, label }) => (
          <NavigationMenuItem key={href}>
            <NavigationMenuLink
              asChild
              className={navigationMenuTriggerStyle()}
              active={inResumes && href === drafts.href}
            >
              <Link href={href} onNavigate={(event) => visitSection(href, event)}>
                {label}
              </Link>
            </NavigationMenuLink>
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}

export function MobileNavigation() {
  const { library, questions } = useHomeLinks();
  const destination = useRef<string | null>(null);
  const layout = useScreenLayout();
  if (layout !== "mobile") return null;

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          className="size-11 min-[821px]:hidden"
          aria-label="打开导航"
        >
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="top"
        className="max-h-dvh overflow-y-auto"
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          const section = destination.current && document.getElementById(destination.current);
          destination.current = null;
          if (!section) return;
          event.preventDefault();
          section.focus({ preventScroll: true });
        }}
      >
        <SheetHeader>
          <SheetTitle>简序</SheetTitle>
        </SheetHeader>
        <nav aria-label="主导航" className="flex flex-col gap-1 px-4 pb-6">
          {[drafts, library, ...examples, questions].map(({ href, label }) => (
            <SheetClose asChild key={href}>
              <Button asChild variant="ghost" size="lg" className="min-h-11 justify-between">
                <Link
                  href={href}
                  onNavigate={(event) => {
                    destination.current = href.split("#")[1] ?? null;
                    visitSection(href, event);
                  }}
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
