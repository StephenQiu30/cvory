import { useState, type ReactNode } from "react";
import { SortableList, SortableRow } from "./sortable-list";
import {
  Check,
  Ellipsis,
  X,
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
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

interface SectionActions {
  rename: (id: string, title: string) => void;
  move: (id: string, targetId: string) => void;
  remove: (section: ResumeSection) => void;
}

export function SectionList({
  compact = false,
  sections,
  activeId,
  onSelect,
  onVisibilityChange,
  actions,
}: {
  readonly compact?: boolean;
  readonly sections: readonly ResumeSection[];
  readonly activeId: string;
  readonly onSelect: (id: string) => void;
  readonly onVisibilityChange: (id: string, visible: boolean) => void;
  readonly actions?: SectionActions;
}) {
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const finishRename = (id: string) => {
    setRenaming(null);
    requestAnimationFrame(() => document.getElementById(`manage-section-${id}`)?.focus());
  };
  const rows = [
    { id: "basics", title: "基本信息", visible: true, section: null },
    ...sections.map((section) => ({ ...section, section })),
  ];
  const list = (
    <ul aria-label="章节列表" className="grid w-full min-w-0 gap-1">
      {rows.map(({ id, title, visible, section }, index) => {
        const className = "flex min-w-0 items-center gap-1";
        const content = (handle: ReactNode) =>
          actions && renaming?.id === id ? (
            <form
              className="w-full"
              onSubmit={(event) => {
                event.preventDefault();
                if (!renaming.title.trim()) return;
                actions.rename(id, renaming.title.trim());
                finishRename(id);
              }}
            >
              <InputGroup>
                <InputGroupInput
                  autoFocus
                  aria-label="章节名称"
                  value={renaming.title}
                  onChange={(event) => setRenaming({ id, title: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      event.stopPropagation();
                      finishRename(id);
                    }
                  }}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="submit"
                    aria-label="保存章节名称"
                    title="保存章节名称"
                    disabled={!renaming.title.trim()}
                  >
                    <Check aria-hidden="true" />
                  </InputGroupButton>
                  <InputGroupButton
                    type="button"
                    aria-label="取消重命名"
                    title="取消重命名"
                    onClick={() => {
                      finishRename(id);
                    }}
                  >
                    <X aria-hidden="true" />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </form>
          ) : (
            <>
              {handle}
              <Button
                variant={activeId === id ? "secondary" : "ghost"}
                size={compact ? "icon" : "default"}
                aria-label={title}
                className={cn(compact ? "mx-auto" : "min-w-0 flex-1 justify-start")}
                aria-current={activeId === id ? "location" : undefined}
                disabled={!visible}
                title={title}
                onClick={() => onSelect(id)}
              >
                <SectionIcon
                  type={section?.type ?? "basics"}
                  dataIcon={compact ? undefined : "inline-start"}
                />
                {!compact && <span className="truncate">{title}</span>}
              </Button>
              {!compact && (
                <Switch
                  aria-label={`显示${title}`}
                  disabled={!section}
                  checked={visible}
                  onCheckedChange={(checked) => onVisibilityChange(id, checked)}
                />
              )}
              {actions && section && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      id={`manage-section-${id}`}
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`管理${title}`}
                      title={`管理${title}`}
                    >
                      <Ellipsis aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuGroup>
                      <DropdownMenuItem onSelect={() => setRenaming({ id, title })}>
                        重命名
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={index === 1}
                        onSelect={() => actions.move(id, rows[index - 1].id)}
                      >
                        上移
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={index === rows.length - 1}
                        onSelect={() => actions.move(id, rows[index + 1].id)}
                      >
                        下移
                      </DropdownMenuItem>
                      {section.type === "custom" && (
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => actions.remove(section)}
                        >
                          删除章节
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </>
          );
        return actions && section ? (
          <SortableRow
            as="li"
            key={id}
            item={section}
            label={`拖动排序：${title}`}
            className={className}
            disabled={renaming?.id === id}
          >
            {content}
          </SortableRow>
        ) : (
          <li key={id} className={className}>
            {content(null)}
          </li>
        );
      })}
    </ul>
  );
  return actions ? (
    <SortableList items={sections} move={actions.move}>
      {list}
    </SortableList>
  ) : (
    list
  );
}
