"use client";

import * as React from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { ActionMenuContent } from "@/components/shared/action-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>;
}

export const AppearanceProvider = ThemeProvider;

export function ModeToggle({ submenu = false }: { submenu?: boolean }) {
  const { theme, setTheme } = useTheme();

  const choices = (
    <DropdownMenuRadioGroup aria-label="外观主题" value={theme} onValueChange={setTheme}>
      <DropdownMenuRadioItem value="light">
        <SunIcon />
        浅色
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="dark">
        <MoonIcon />
        深色
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="system">
        <MonitorIcon />
        跟随系统
      </DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
  );

  if (submenu) {
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <SunIcon className="dark:hidden" />
          <MoonIcon className="hidden dark:block" />
          外观主题
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>{choices}</DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="max-[821px]:size-11"
          aria-label="切换主题"
          title="外观主题"
        >
          <SunIcon className="scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
          <MoonIcon className="absolute scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
          <span className="sr-only">切换主题</span>
        </Button>
      </DropdownMenuTrigger>
      <ActionMenuContent className="w-36">
        <DropdownMenuGroup>
          <DropdownMenuLabel>外观主题</DropdownMenuLabel>
          {choices}
        </DropdownMenuGroup>
      </ActionMenuContent>
    </DropdownMenu>
  );
}

export const ThemeMenu = ModeToggle;
