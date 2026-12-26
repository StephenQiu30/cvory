import { SectionHeading } from "@/components/layout/headings";
import { SortableList, SortableRow } from "./sortable-list";
import {
  LayoutTemplate,
  Plus,
  ArrowUp,
  ArrowDown,
  EyeOff,
  Eye,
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
  onAdd,
  toggle,
  move,
  moveItem,
}: SectionListProps) {
  const [manage, setManage] = useState(false);
  const visible = sections.filter((s) => s.visible);
  const rows = manage ? sections : visible;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-1 px-1">
        <SectionHeading size="compact">简历章节</SectionHeading>
        <Button
          variant={manage ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={manage}
          onClick={() => setManage(!manage)}
        >
          {manage ? "完成" : "管理"}
        </Button>
      </div>
      <nav
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-1 py-1"
        aria-label="章节导航"
      >
        <Button
          variant={selection.sectionId === "basics" ? "secondary" : "ghost"}
          className="min-h-10 w-full justify-start"
          aria-current={selection.sectionId === "basics" ? "true" : undefined}
          onClick={() => onSelect({ sectionId: "basics" })}
        >
          <UserRound data-icon="inline-start" />
          基本信息
        </Button>
        <SortableList items={rows} move={move}>
          <ul aria-label="章节列表" className="flex flex-col gap-1">
            {rows.map((s, i) => {
              const active = selection.sectionId === s.id;
              const label = (s.visible ? "隐藏" : "显示") + s.title;
              return (
                <SortableRow
                  key={s.id}
                  as="li"
                  item={s}
                  disabled={!manage}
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
                            previous={rows[i - 1]?.id}
                            next={rows[i + 1]?.id}
                            move={(target) => move(s.id, target)}
                          />
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={label}
                            title={label}
                            onClick={() => toggle(s)}
                          >
                            {s.visible ? <Eye /> : <EyeOff />}
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant={active ? "secondary" : "ghost"}
                          className="min-h-10 w-full justify-start"
                          aria-current={active ? "true" : undefined}
                          onClick={() =>
                            onSelect({
                              sectionId: s.id,
                              itemId: active ? selection.itemId : undefined,
                            })
                          }
                        >
                          <SectionIcon type={s.type} dataIcon="inline-start" />
                          <span className="truncate">{s.title}</span>
                          {s.items.length > 0 && (
                            <span
                              aria-hidden
                              className="text-foreground/75 ml-auto text-xs tabular-nums"
                            >
                              {s.items.length}
                            </span>
                          )}
                        </Button>
                      )}
                      {active && s.visible && s.items.length > 1 && (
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
                                          className="w-full min-w-0 justify-start max-[820px]:min-h-10"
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
                      )}
                    </>
                  )}
                </SortableRow>
              );
            })}
          </ul>
        </SortableList>
        <Button variant="ghost" className="min-h-10 justify-start" onClick={onAdd}>
          <Plus data-icon="inline-start" />
          添加章节
        </Button>
      </nav>
      <Button
        variant="secondary"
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
