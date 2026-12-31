"use client";

import { Text } from "@/components/ui/typeset";
import { useState } from "react";
import { BookOpen, Check, ChevronDown, ChevronUp, Copy, Plus } from "lucide-react";
import { FieldTitle } from "@/components/ui/field";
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
  title,
  sectionType,
  onInsertHtml,
}: {
  readonly title: string;
  readonly sectionType: ResumeSectionType;
  readonly onInsertHtml: (snippetHtml: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<ExampleRoleFilter>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const pool = getExamplesForSection(sectionType);
  const filters = EXAMPLE_ROLE_FILTERS.filter(
    (filter) => filter.value === "all" || pool.some((item) => item.role === filter.value)
  );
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
      <div className="flex items-center justify-between gap-2">
        <FieldTitle className="min-w-0 break-all">{title}</FieldTitle>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mobile-control text-muted-foreground -mr-2 shrink-0"
          >
            <BookOpen data-icon="inline-start" aria-hidden="true" />
            参考写法
            {open ? (
              <ChevronUp data-icon="inline-end" aria-hidden="true" />
            ) : (
              <ChevronDown data-icon="inline-end" aria-hidden="true" />
            )}
          </Button>
        </CollapsibleTrigger>
      </div>

      <CollapsibleContent className="flex flex-col gap-3">
        <Text muted size="xs" className="leading-5">
          请按真实经历改写示例中的职责和数据。
        </Text>
        {filters.length > 2 && (
          <ToggleGroup
            type="single"
            size="sm"
            spacing={1}
            className="max-w-full flex-wrap"
            value={role}
            aria-label="筛选范文岗位方向"
            onValueChange={(value) => {
              if (value) setRole(value as ExampleRoleFilter);
            }}
          >
            {filters.map((filter) => (
              <ToggleGroupItem key={filter.value} value={filter.value}>
                {filter.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}

        <ItemGroup className="gap-2">
          {examples.map((item) => {
            const text = item.html.replaceAll("</li><li>", "\n").replace(/<[^>]+>/g, "");
            return (
              <Item
                key={item.id}
                variant="muted"
                size="sm"
                role="listitem"
                className="flex-col items-stretch gap-2 p-3"
              >
                <ItemContent className="min-w-0">
                  <ItemTitle className="line-clamp-none">
                    <Badge variant="outline">{item.roleLabel}</Badge>
                    <Text as="span">{item.summary}</Text>
                  </ItemTitle>
                  <ItemDescription className="text-foreground/85 line-clamp-none leading-6 whitespace-pre-line">
                    {text}
                  </ItemDescription>
                </ItemContent>
                <ItemActions className="justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mobile-control"
                    onClick={() => void handleCopy(item.id, text)}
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
                    size="sm"
                    className="mobile-control"
                    onClick={() => {
                      onInsertHtml(item.html);
                      setOpen(false);
                    }}
                  >
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    插入末尾
                  </Button>
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      </CollapsibleContent>
    </Collapsible>
  );
}
