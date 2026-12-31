"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Text } from "@/components/ui/typeset";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export function Disclosure({
  title,
  children,
  keepMounted,
}: {
  title: ReactNode;
  children: ReactNode;
  keepMounted?: boolean;
}) {
  return (
    <Collapsible className="min-w-0">
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="mobile-control group h-auto w-full justify-start text-left whitespace-normal"
        >
          <Text as="span" className="flex min-w-0 flex-wrap items-center gap-2 wrap-anywhere">
            {title}
          </Text>
          <ChevronDown aria-hidden className="ml-auto group-aria-expanded:rotate-180" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent
        forceMount={keepMounted || undefined}
        className="grid min-w-0 gap-3 pt-2 text-sm data-closed:hidden"
      >
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
