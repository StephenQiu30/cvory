"use client";

import { Text } from "@/components/ui/typeset";
import { IconButton } from "@/components/shared/icon-button";
import { connectAccount, useAppearance } from "@/lib/client-state";
import * as React from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { ActionMenuContent } from "@/components/shared/action-menu";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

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

function ClientState() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  React.useLayoutEffect(connectAccount, []);
  React.useLayoutEffect(() => {
    useAppearance.setState({ theme, resolvedTheme, setTheme });
  }, [theme, resolvedTheme, setTheme]);
  return null;
}

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider {...props}>
      <ClientState />
      {children}
    </NextThemesProvider>
  );
}

export const AppearanceProvider = ThemeProvider;

const themes = [
  { value: "light", label: "浅色", icon: SunIcon },
  { value: "dark", label: "深色", icon: MoonIcon },
  { value: "system", label: "跟随系统", icon: MonitorIcon },
];

export function ThemePicker() {
  const { theme, setTheme } = useAppearance();
  return (
    <ToggleGroup
      type="single"
      aria-label="外观主题"
      value={theme ?? "system"}
      onValueChange={(v) => {
        if (v) setTheme(v);
      }}
      className="max-sm:w-full"
    >
      {themes.map(({ value, label, icon: Icon }) => (
        <ToggleGroupItem key={value} value={value} className="mobile-control max-sm:flex-1">
          <Icon className="max-[380px]:hidden" />
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function ModeToggle({ submenu = false }: { submenu?: boolean }) {
  const { theme, setTheme } = useAppearance();

  const choices = (
    <DropdownMenuRadioGroup aria-label="外观主题" value={theme} onValueChange={setTheme}>
      {themes.map(({ value, label, icon: Icon }) => (
        <DropdownMenuRadioItem key={value} value={value}>
          <Icon />
          {label}
        </DropdownMenuRadioItem>
      ))}{" "}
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
        <IconButton size="icon-lg" label="切换主题" title="外观主题">
          <SunIcon className="scale-100 rotate-0 motion-safe:transition-transform dark:scale-0 dark:-rotate-90" />
          <MoonIcon className="absolute scale-0 rotate-90 motion-safe:transition-transform dark:scale-100 dark:rotate-0" />
          <Text as="span" className="sr-only">
            切换主题
          </Text>
        </IconButton>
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
