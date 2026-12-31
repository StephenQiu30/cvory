import { Text } from "@/components/ui/typeset";
import { workFields } from "@/lib/contract/contract";
import { useEffect, useRef, useState } from "react";
import type { useEditorLayout } from "@/components/layout/editor-layout";
import { SectionHeading } from "@/components/layout/headings";
import { IconButton } from "@/components/shared/icon-button";
import { SortableList, SortableRow } from "./sortable-list";
import {
  LayoutTemplate,
  Plus,
  ArrowUp,
  ArrowDown,
  ChevronsUpDown,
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
import {
  SidebarHeader,
  SidebarTrigger,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuBadge,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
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
  layout: ReturnType<typeof useEditorLayout>;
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
      <IconButton
        size="icon-xs"
        label={"上移" + name}
        title="上移"
        disabled={!previous}
        onClick={() => previous && move(previous)}
      >
        <ArrowUp />
      </IconButton>
      <IconButton
        size="icon-xs"
        label={"下移" + name}
        title="下移"
        disabled={!next}
        onClick={() => next && move(next)}
      >
        <ArrowDown />
      </IconButton>
    </div>
  );
}

function SectionItems({
  section,
  manage,
  selection,
  moveItem,
  onSelect,
}: Pick<SectionListProps, "selection" | "moveItem" | "onSelect"> & {
  section: ResumeSection;
  manage: boolean;
}) {
  const { items, id, title } = section;
  const move = (from: string, to: string) => moveItem(id, from, to);
  return (
    <SortableList items={items} move={move}>
      <SidebarMenuSub aria-label={title + "条目"} className="mr-0 pr-0">
        {items.map((item, index) => {
          const current = item.id === selection.itemId;
          const name =
            (section.type === "work" && workFields(item).subtitle) ||
            item.title ||
            item.subtitle ||
            "第 " + (index + 1) + " 条";
          const year = item.start_month.slice(0, 4);
          if (!manage) {
            return (
              <SidebarMenuSubItem key={item.id}>
                <SidebarMenuSubButton asChild size="sm" isActive={current}>
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    className="mobile-control w-full justify-start"
                    aria-current={current || undefined}
                    title={name}
                    onClick={() => onSelect({ sectionId: id, itemId: item.id })}
                  >
                    <Text as="span" className="truncate">
                      {name}
                    </Text>
                    {year && <time className="ml-auto shrink-0">{year}</time>}
                  </Button>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            );
          }
          return (
            <SortableRow
              key={item.id}
              as={SidebarMenuSubItem}
              item={item}
              label={"拖动" + name}
              className="flex min-w-0 items-center"
            >
              {(grip) => (
                <>
                  {grip}
                  <Text as="span" className="min-w-0 flex-1 truncate" title={name}>
                    {name}
                  </Text>
                  <StepButtons
                    name={name}
                    previous={items[index - 1]?.id}
                    next={items[index + 1]?.id}
                    move={(target) => move(item.id, target)}
                  />
                </>
              )}
            </SortableRow>
          );
        })}
      </SidebarMenuSub>
    </SortableList>
  );
}

type NavigationProps = Omit<SectionListProps, "template" | "onTrial" | "onAdd">;

function SectionRow({
  section,
  index,
  manage,
  selection,
  sections,
  layout,
  onSelect,
  toggle,
  move,
  moveItem,
}: NavigationProps & { section: ResumeSection; index: number; manage: boolean }) {
  const { open } = useSidebar();
  const dragAction = layout === "wide" && open;
  const { id, title, items } = section;
  const active = selection.sectionId === id;
  const hasItems = items.length > 1;
  const showItems = active && open && section.visible && hasItems;
  const current = active && (!showItems || !items.some((item) => item.id === selection.itemId));
  return (
    <SortableRow
      as={SidebarMenuItem}
      item={section}
      handle={manage ? "button" : dragAction ? "action" : "none"}
      label={"拖动" + title}
    >
      {(grip) => (
        <>
          {manage ? (
            <div className="flex min-h-8 items-center">
              {grip}
              <Text as="span" className="min-w-0 flex-1 truncate" title={title}>
                {title}
              </Text>
              <StepButtons
                name={title}
                previous={sections[index - 1]?.id}
                next={sections[index + 1]?.id}
                move={(target) => move(id, target)}
              />
              <Switch
                className="mx-3"
                size="sm"
                aria-label={title}
                title={(section.visible ? "隐藏" : "显示") + title}
                checked={section.visible}
                onCheckedChange={() => toggle(section)}
              />
            </div>
          ) : (
            <>
              <SidebarMenuButton
                className={cn("mobile-control", hasItems && "pr-8")}
                isActive={active}
                aria-current={current || undefined}
                tooltip={title}
                title={open ? title : undefined}
                onClick={() =>
                  onSelect({
                    sectionId: id,
                    itemId: active ? selection.itemId : undefined,
                  })
                }
              >
                <SectionIcon type={section.type} />
                <Text as="span">{title}</Text>
              </SidebarMenuButton>
              {hasItems && (
                <SidebarMenuBadge
                  aria-hidden
                  className={cn(
                    "max-[821px]:translate-y-1.5",
                    dragAction && "group-focus-within/menu-item:hidden group-hover/menu-item:hidden"
                  )}
                >
                  {items.length}
                </SidebarMenuBadge>
              )}
              {grip}
            </>
          )}
          {showItems && (
            <SectionItems
              section={section}
              manage={manage}
              selection={selection}
              moveItem={moveItem}
              onSelect={onSelect}
            />
          )}
        </>
      )}
    </SortableRow>
  );
}

export function SectionList({ template, onTrial, onAdd, ...navigation }: SectionListProps) {
  const { layout, sections, selection, move, onSelect } = navigation;
  const { open } = useSidebar();
  const [manage, setManage] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const visible = manage ? sections : sections.filter((section) => section.visible);
  const triggerLabel = open ? "收起章节栏" : "展开章节栏";
  const basics = selection.sectionId === "basics";

  useEffect(() => {
    if (manage) return;
    nav.current?.querySelector('[aria-current="true"]')?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }, [selection.sectionId, selection.itemId, open, manage]);

  return (
    <>
      <SidebarHeader
        className={cn(
          "flex-row items-center gap-1",
          !open && "justify-center",
          layout === "compact" && "pr-12"
        )}
      >
        {open && (
          <>
            <SidebarGroupLabel asChild className="mr-auto">
              <SectionHeading size="compact">简历章节</SectionHeading>
            </SidebarGroupLabel>
            <Button
              variant={manage ? "secondary" : "ghost"}
              size="sm"
              className="mobile-control"
              aria-pressed={manage}
              onClick={() => setManage(!manage)}
            >
              {manage ? "完成" : "管理"}
            </Button>
          </>
        )}
        {layout === "wide" && (
          <SidebarTrigger
            size="icon"
            aria-expanded={open}
            aria-label={triggerLabel}
            title={triggerLabel}
            onClick={() => setManage(false)}
          />
        )}
      </SidebarHeader>
      <SidebarContent className="overflow-hidden">
        <nav
          ref={nav}
          aria-label="章节导航"
          className={cn(
            "flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain",
            !open && "no-scrollbar"
          )}
        >
          <SidebarGroup className="pt-0">
            <SidebarGroupContent>
              <SortableList items={visible} move={move}>
                <SidebarMenu
                  aria-label="章节列表"
                  className="gap-1.5 [&_[data-slot=sidebar-menu-button]]:min-h-9 [&_[data-slot=sidebar-menu-button][data-active=true]]:font-semibold"
                >
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={basics}
                      className="mobile-control"
                      aria-current={basics || undefined}
                      tooltip="基本信息"
                      onClick={() => onSelect({ sectionId: "basics" })}
                    >
                      <UserRound aria-hidden />
                      <Text as="span">基本信息</Text>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  {visible.map((section, index) => (
                    <SectionRow
                      key={section.id}
                      section={section}
                      index={index}
                      manage={manage}
                      {...navigation}
                    />
                  ))}
                </SidebarMenu>
              </SortableList>
            </SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup className="mt-auto pb-0">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  className="mobile-control h-9 justify-center"
                  tooltip="添加章节"
                  onClick={onAdd}
                >
                  <Plus aria-hidden />
                  <Text as="span">添加章节</Text>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="mobile-control"
              aria-label={"当前模板，" + template}
              tooltip={"当前模板 · " + template}
              onClick={onTrial}
            >
              <LayoutTemplate aria-hidden />
              <Text as="span" className="truncate">
                {template}
              </Text>
              {open && <ChevronsUpDown className="ml-auto" aria-hidden />}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </>
  );
}
