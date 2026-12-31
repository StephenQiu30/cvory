import { Text } from "@/components/ui/typeset";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Undo2, Redo2 } from "lucide-react";
import { SectionHeading } from "@/components/layout/headings";
import { IconButton } from "@/components/shared/icon-button";
import { ButtonGroup } from "@/components/ui/button-group";
import { cn } from "@/lib/utils";
import type { ResumeSection } from "@/lib/contract/contract";
import { SectionIcon } from "./section-list";

export function WritingHeader({
  section,
  title,
  children,
  compact,
  trial,
}: {
  section?: ResumeSection;
  title?: string;
  children?: ReactNode;
  compact?: boolean;
  trial?: boolean;
}) {
  return (
    <div className={cn("flex shrink-0 items-center gap-1", compact ? "min-h-10" : "min-h-14")}>
      <SectionIcon
        type={section?.type ?? "basics"}
        className="text-muted-foreground mr-1 size-4 shrink-0 max-[359px]:hidden"
      />
      <SectionHeading
        className="min-w-0 flex-1 truncate"
        data-trial-heading={trial ? "" : undefined}
      >
        {title ?? section?.title ?? "基本信息"}
      </SectionHeading>
      {children}
    </div>
  );
}

export function EntryPager({
  section,
  itemId,
  onSelect,
}: {
  section: ResumeSection;
  itemId?: string;
  onSelect: (id: string) => void;
}) {
  const index = section.items.findIndex((row) => row.id === itemId);
  if (index < 0 || section.items.length < 2) return null;
  const previous = section.items[index - 1],
    next = section.items[index + 1];
  return (
    <>
      <IconButton disabled={!previous} label="上一条" onClick={() => onSelect(previous.id)}>
        <ChevronLeft />
      </IconButton>
      <Text as="span" muted size="xs" className="tabular-nums" aria-live="polite">
        {index + 1} / {section.items.length}
      </Text>
      <IconButton disabled={!next} label="下一条" onClick={() => onSelect(next.id)}>
        <ChevronRight />
      </IconButton>
    </>
  );
}

export function EditHistory({
  canUndo,
  canRedo,
  step,
  trial = false,
}: {
  canUndo: boolean;
  canRedo: boolean;
  step: (forward: boolean) => void;
  trial?: boolean;
}) {
  return (
    <ButtonGroup data-editor-history="" aria-label="编辑历史">
      <IconButton label="撤销" disabled={!canUndo} onClick={() => step(false)}>
        <Undo2 />
      </IconButton>
      <IconButton
        label="重做"
        className={cn(!trial && "hidden min-[821px]:inline-flex")}
        disabled={!canRedo}
        onClick={() => step(true)}
      >
        <Redo2 />
      </IconButton>
    </ButtonGroup>
  );
}
