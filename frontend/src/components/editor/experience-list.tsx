import { ArrowDown, ArrowUp, Ellipsis, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  stripHtmlToText,
  type ResumeSection,
  type ResumeSectionItem,
} from "@/lib/contract/contract";
import { SortableList, SortableRow } from "./sortable-list";

export function ExperienceList({
  section,
  onMove,
  onEdit,
  onDelete,
}: {
  section: ResumeSection;
  onMove: (id: string, targetId: string) => void;
  onEdit: (id: string) => void;
  onDelete: (item: ResumeSectionItem) => void;
}) {
  return (
    <SortableList items={section.items} move={onMove}>
      <div className="space-y-4">
        {section.items.map((item, idx) => {
          const title = item.title || section.title;
          const summary = stripHtmlToText(item.content_html);
          return (
            <SortableRow
              as="article"
              key={item.id}
              item={item}
              domId={`item-${item.id}`}
              label={`拖动排序：${title}`}
              disabled={section.items.length < 2}
              className="bg-background grid gap-1"
            >
              {(handle) => (
                <>
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1">
                      {handle}
                      <h3 className="min-w-0 font-medium break-words">{title}</h3>
                    </div>
                    <div className="flex items-center">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`编辑${title}`}
                        onClick={() => onEdit(item.id)}
                      >
                        编辑
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`更多条目操作：${title}`}
                          >
                            <Ellipsis />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuGroup>
                            <DropdownMenuItem
                              disabled={idx === 0}
                              onSelect={() => onMove(item.id, section.items[idx - 1].id)}
                            >
                              <ArrowUp />
                              上移
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={idx === section.items.length - 1}
                              onSelect={() => onMove(item.id, section.items[idx + 1].id)}
                            >
                              <ArrowDown />
                              下移
                            </DropdownMenuItem>
                            <DropdownMenuItem variant="destructive" onSelect={() => onDelete(item)}>
                              <Trash2 />
                              删除条目
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  <p className="text-muted-foreground text-sm">
                    {[
                      item.subtitle,
                      [item.start_month, item.is_current ? "至今" : item.end_month]
                        .filter(Boolean)
                        .join(" – "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {summary && <p className="line-clamp-3 text-sm leading-relaxed">{summary}</p>}
                </>
              )}
            </SortableRow>
          );
        })}
      </div>
    </SortableList>
  );
}
