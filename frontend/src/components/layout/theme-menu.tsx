"use client";

import { Eclipse } from "lucide-react";
import { ThemeProvider, useTheme } from "next-themes";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AppearanceProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="cvory:theme"
    >
      {children}
    </ThemeProvider>
  );
}

export function ThemeMenu({ submenu = false }: { submenu?: boolean }) {
  const { theme, setTheme } = useTheme();
  const choices = (
    <DropdownMenuRadioGroup aria-label="外观主题" value={theme} onValueChange={setTheme}>
      <DropdownMenuRadioItem value="light">浅色</DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="dark">深色</DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="system">跟随系统</DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
  );
  if (submenu)
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>外观主题</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>{choices}</DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="外观主题" title="外观主题">
          <Eclipse />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{choices}</DropdownMenuContent>
    </DropdownMenu>
  );
}
