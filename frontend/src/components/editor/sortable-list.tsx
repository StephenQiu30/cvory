"use client";

import { useId, type ComponentProps, type ComponentType, type ReactNode } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarMenuAction } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

interface ListItem {
  readonly id: string;
  readonly title: string;
}

// Resolve both positions against the latest draft, including after a concurrent edit.
export function moveById<T extends ListItem>(
  items: readonly T[],
  fromId: string,
  toId: string
): readonly T[] {
  const from = items.findIndex((item) => item.id === fromId);
  const to = items.findIndex((item) => item.id === toId);
  return from === -1 || to === -1 || from === to ? items : arrayMove([...items], from, to);
}

export function SortableList({
  items,
  move,
  children,
}: {
  items: readonly ListItem[];
  move: (from: string, to: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      scrollBehavior: "auto",
    })
  );
  function position(key: string | number) {
    return `第 ${items.findIndex((item) => item.id === key) + 1} 项，共 ${items.length} 项`;
  }
  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={(args) =>
        args.pointerCoordinates ? pointerWithin(args) : closestCenter(args)
      }
      accessibility={{
        screenReaderInstructions: {
          draggable: "按空格开始排序，用上下方向键移动，再按空格确认或按 Escape 取消。",
        },
        announcements: {
          onDragStart: ({ active }) => `开始排序，${position(active.id)}。`,
          onDragOver: ({ over }) => (over ? `移动至${position(over.id)}。` : "已离开列表。"),
          onDragEnd: ({ over }) => (over ? `已放置于${position(over.id)}。` : "已取消排序。"),
          onDragCancel: () => "已取消排序。",
        },
      }}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id) move(String(active.id), String(over.id));
      }}
    >
      <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

export function SortableRow({
  as: Tag,
  item,
  handle = "button",
  label,
  className,
  children,
}: {
  as: ComponentType<ComponentProps<"li">>;
  item: ListItem;
  handle?: "button" | "action" | "none";
  label: string;
  className?: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    disabled: handle === "none",
    attributes: { roleDescription: "排序手柄" },
  });
  const gripProps = {
    ...attributes,
    ...listeners,
    ref: setActivatorNodeRef,
    "aria-label": label,
    title: label,
    className: "cursor-grab touch-none active:cursor-grabbing",
  };
  return (
    <Tag
      ref={setNodeRef}
      data-sorting={isDragging || undefined}
      className={cn(
        "group/sort data-sorting:bg-card data-sorting:rounded-lg data-sorting:shadow-sm",
        className
      )}
      style={{
        transform: CSS.Translate.toString(transform && { ...transform, x: 0 }),
        transition,
        position: isDragging ? "relative" : undefined,
        zIndex: isDragging ? 1 : undefined,
      }}
    >
      {children(
        handle === "action" ? (
          <SidebarMenuAction type="button" showOnHover {...gripProps}>
            <GripVertical aria-hidden />
          </SidebarMenuAction>
        ) : handle === "button" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            {...gripProps}
            className={cn(gripProps.className, "mobile-icon")}
          >
            <GripVertical aria-hidden />
          </Button>
        ) : null
      )}
    </Tag>
  );
}
