"use client";

import { useState } from "react";
import { BookOpen, Check, ChevronDown, ChevronUp, Copy, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ResumeSectionType } from "@/lib/contract/contract";
import {
  EXAMPLE_ROLE_FILTERS,
  getExamplesForSection,
  type ExampleRoleFilter,
} from "@/lib/templates/writing-examples";

export function WritingExamplesHelper({
  sectionType,
  onInsertHtml,
}: {
  readonly sectionType: ResumeSectionType;
  readonly onInsertHtml: (snippetHtml: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<ExampleRoleFilter>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const examples = getExamplesForSection(sectionType, role);

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts; insertion button still works.
    }
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="flex flex-col gap-2">
      <div>
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="xs">
            <BookOpen data-icon="inline-start" aria-hidden="true" />
            STAR 范文与写作参考
            {open ? (
              <ChevronUp data-icon="inline-end" aria-hidden="true" />
            ) : (
              <ChevronDown data-icon="inline-end" aria-hidden="true" />
            )}
          </Button>
        </CollapsibleTrigger>
      </div>

      <CollapsibleContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-muted-foreground text-xs">按方向筛选范例，一键插入或复制改写</span>
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            className="flex-wrap"
            value={role}
            aria-label="筛选范文岗位方向"
            onValueChange={(value) => {
              if (value) setRole(value as ExampleRoleFilter);
            }}
          >
            {EXAMPLE_ROLE_FILTERS.map((filter) => (
              <ToggleGroupItem key={filter.value} value={filter.value}>
                {filter.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <ItemGroup className="gap-2">
          {examples.map((item) => (
            <Item key={item.id} variant="outline" size="sm" role="listitem">
              <ItemContent className="min-w-0">
                <ItemTitle>
                  <Badge variant="secondary">{item.roleLabel}</Badge>
                  <span>{item.summary}</span>
                </ItemTitle>
                <ItemDescription className="line-clamp-none">{item.text}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => void handleCopy(item.id, item.text)}
                >
                  {copiedId === item.id ? (
                    <Check data-icon="inline-start" aria-hidden="true" />
                  ) : (
                    <Copy data-icon="inline-start" aria-hidden="true" />
                  )}
                  {copiedId === item.id ? "已复制" : "复制"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => onInsertHtml(item.html)}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  插入正文
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      </CollapsibleContent>
    </Collapsible>
  );
}
