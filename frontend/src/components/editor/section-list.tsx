import AnimatedContent from "@/components/react-bits/AnimatedContent";
import { SectionHeading } from "@/components/layout/headings";
import { SortableList, SortableRow } from "./sortable-list";
import {
  LayoutTemplate,
  Plus,
  ArrowUp,
  ArrowDown,
  PanelLeftClose,
  UserRound,
  BriefcaseBusiness,
  GraduationCap,
  BookOpen,
  Wrench,
  School,
  Trophy,
  Tags,
  Search,
  PanelsTopLeft,
  MessageSquareText,
  Blocks,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Item } from "@/components/ui/item";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import type { Selection } from "@/lib/storage/authoring";
import { createDefaultSections, type ResumeSection } from "@/lib/contract/contract";
import { cn } from "@/lib/utils";

const sectionIcons = {
  basics: UserRound,
  work: BriefcaseBusiness,
  education: GraduationCap,
  projects: BookOpen,
  skills: Wrench,
  campus: School,
  awards: Trophy,
  other: Tags,
  research: Search,
  portfolio: PanelsTopLeft,
  summary: MessageSquareText,
  custom: Blocks,
};
export function SectionIcon({
  type,
  dataIcon,
  className,
}: {
  type: ResumeSection["type"] | "basics";
  dataIcon?: "inline-start" | "inline-end";
  className?: string;
}) {
  const Icon = sectionIcons[type];
  return <Icon aria-hidden data-icon={dataIcon} className={className} />;
}

/** Imported and earlier documents may contain only the sections their author used. */
export function getSelectableSections(
  sections: readonly ResumeSection[]
): readonly ResumeSection[] {
  const missing = createDefaultSections().filter(
    (preset) => !sections.some((section) => section.type === preset.type)
  );
  const takenIds = new Set(sections.map((section) => section.id));
  return [
    ...sections,
    ...missing.map((preset) => {
      let id = preset.id;
      while (takenIds.has(id)) id += "-preset";
      takenIds.add(id);
      return { ...preset, id, visible: false };
    }),
  ];
}

interface SectionListProps {
  sections: readonly ResumeSection[];
  selection: Selection;
  template: string;
  onCollapse?: () => void;
  onSelect: (target: Selection) => void;
  onTrial: () => void;
  onAdd: () => void;
  toggle: (section: ResumeSection) => void;
  move: (id: string, target: string) => void;
  moveItem: (section: string, id: string, target: string) => void;
}

function StepButtons({
  name,
  previous,
  next,
  move,
}: {
  name: string;
  previous?: string;
  next?: string;
  move: (id: string) => void;
}) {
  return (
    <div className="flex shrink-0">
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={"上移" + name}
        title="上移"
        aria-disabled={!previous}
        onClick={() => previous && move(previous)}
      >
        <ArrowUp />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={"下移" + name}
        title="下移"
        aria-disabled={!next}
        onClick={() => next && move(next)}
      >
        <ArrowDown />
      </Button>
    </div>
  );
}
export function SectionList({
  sections,
  selection,
  template,
  onSelect,
  onTrial,
  onCollapse,
  onAdd,
  toggle,
  move,
  moveItem,
}: SectionListProps) {
  const [manage, setManage] = useState(false);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex min-h-11 items-center gap-1 px-1">
        <SectionHeading size="compact" className="mr-auto">
          简历章节
        </SectionHeading>
        <Button
          variant={manage ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={manage}
          onClick={() => setManage(!manage)}
        >
          {manage ? "完成" : "管理"}
        </Button>
        {onCollapse && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="收起章节栏"
            title="收起章节栏"
            onClick={onCollapse}
          >
            <PanelLeftClose />
          </Button>
        )}
      </div>
      <nav
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-1 py-1"
        aria-label="章节导航"
      >
        <Button
          variant={selection.sectionId === "basics" ? "secondary" : "ghost"}
          className="min-h-11 w-full justify-start"
          aria-current={selection.sectionId === "basics" ? "true" : undefined}
          onClick={() => onSelect({ sectionId: "basics" })}
        >
          <UserRound data-icon="inline-start" />
          基本信息
        </Button>
        <SortableList items={sections} move={move}>
          <ul aria-label="章节列表" className="flex flex-col gap-1">
            {sections.map((s, i) => {
              const active = selection.sectionId === s.id;
              const label = (s.visible ? "隐藏" : "显示") + s.title;
              return (
                <SortableRow
                  key={s.id}
                  as="li"
                  item={s}
                  disabled={!manage && !onCollapse}
                  className="min-w-0"
                  label={"拖动" + s.title}
                >
                  {(handle) => (
                    <>
                      {manage ? (
                        <div className="flex min-w-0 items-center">
                          {handle}
                          <span
                            className={cn(
                              "min-w-0 flex-1 truncate text-sm",
                              !s.visible && "text-foreground/75"
                            )}
                            title={s.title}
                          >
                            {s.title}
                          </span>
                          <StepButtons
                            name={s.title}
                            previous={sections[i - 1]?.id}
                            next={sections[i + 1]?.id}
                            move={(target) => move(s.id, target)}
                          />
                        </div>
                      ) : (
                        <Item
                          size="sm"
                          className={cn(
                            "hover:bg-muted has-focus-visible:bg-muted min-w-0 flex-nowrap p-0",
                            !handle && "pr-3",
                            active && "bg-muted"
                          )}
                        >
                          <Button
                            variant="ghost"
                            className="min-h-11 min-w-0 flex-1 justify-start"
                            aria-current={active ? "true" : undefined}
                            title={s.visible ? s.title : label}
                            onClick={() =>
                              s.visible
                                ? onSelect({
                                    sectionId: s.id,
                                    itemId: active ? selection.itemId : undefined,
                                  })
                                : toggle(s)
                            }
                          >
                            <SectionIcon type={s.type} dataIcon="inline-start" />
                            <span
                              className={cn(
                                "truncate",
                                active && "font-semibold",
                                !s.visible && "text-muted-foreground"
                              )}
                            >
                              {s.title}
                            </span>
                          </Button>
                          <Switch
                            aria-label={s.title}
                            title={label}
                            checked={s.visible}
                            onCheckedChange={() => toggle(s)}
                          />
                          {handle && (
                            <span className="flex shrink-0 group-hover/item:opacity-100 group-has-focus-visible/item:opacity-100 group-data-sorting/sort:opacity-100 motion-safe:transition-opacity pointer-fine:opacity-0">
                              {handle}
                            </span>
                          )}
                        </Item>
                      )}
                      {active && s.visible && s.items.length > 1 && (
                        <AnimatedContent
                          trigger="mount"
                          duration={0.16}
                          distance={4}
                          initialOpacity={0.74}
                        >
                          <SortableList items={s.items} move={(a, b) => moveItem(s.id, a, b)}>
                            <ul
                              className={cn(
                                "my-1 flex flex-col gap-1",
                                !manage && "ml-5 border-l pl-1"
                              )}
                              aria-label={s.title + "条目"}
                            >
                              {s.items.map((it, j) => {
                                const current = it.id === selection.itemId;
                                const name = it.subtitle || it.title || "第 " + (j + 1) + " 条";
                                return (
                                  <SortableRow
                                    key={it.id}
                                    as="li"
                                    item={it}
                                    disabled={!manage}
                                    label={"拖动" + name}
                                    className="flex min-w-0 items-center"
                                  >
                                    {(grip) => (
                                      <>
                                        {grip}
                                        {manage ? (
                                          <>
                                            <span className="min-w-0 flex-1 truncate text-xs">
                                              {name}
                                            </span>
                                            <StepButtons
                                              name={name}
                                              previous={s.items[j - 1]?.id}
                                              next={s.items[j + 1]?.id}
                                              move={(target) => moveItem(s.id, it.id, target)}
                                            />
                                          </>
                                        ) : (
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            className="w-full min-w-0 justify-start max-[821px]:min-h-10"
                                            aria-current={current ? "true" : undefined}
                                            title={name}
                                            onClick={() =>
                                              onSelect({ sectionId: s.id, itemId: it.id })
                                            }
                                          >
                                            <span
                                              className={cn(
                                                "truncate",
                                                current ? "font-semibold" : "text-foreground/75"
                                              )}
                                            >
                                              {name}
                                            </span>
                                            <span className="text-foreground/75 ml-auto text-xs">
                                              {it.start_month.slice(0, 4)}
                                            </span>
                                          </Button>
                                        )}
                                      </>
                                    )}
                                  </SortableRow>
                                );
                              })}
                            </ul>
                          </SortableList>
                        </AnimatedContent>
                      )}
                    </>
                  )}
                </SortableRow>
              );
            })}
          </ul>
        </SortableList>
      </nav>
      <Button variant="outline" className="mx-1 min-h-10" onClick={onAdd}>
        <Plus data-icon="inline-start" />
        添加章节
      </Button>
      <Button
        variant="ghost"
        size="lg"
        className="mx-1 h-auto min-h-14 justify-start"
        onClick={onTrial}
      >
        <LayoutTemplate data-icon="inline-start" />
        <span className="flex min-w-0 flex-col items-start gap-0.5">
          <span className="text-foreground/75 text-xs">当前模板</span>
          <span className="max-w-full truncate">{template}</span>
        </span>
      </Button>
    </div>
  );
}
