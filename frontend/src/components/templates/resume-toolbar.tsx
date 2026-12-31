import { LayoutGrid, List } from "lucide-react";
import { ListToolbar, SearchField } from "@/components/shared/list-controls";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

interface ToolbarProps {
  showSources: boolean;
  searchQuery: string;
  source: string;
  layout: string;
  setSource: (value: string) => void;
  setLayout: (value: string) => void;
  setSearchQuery: (value: string) => void;
}

export function ResumeToolbar({
  showSources,
  searchQuery,
  source,
  layout,
  setSource,
  setLayout,
  setSearchQuery,
}: ToolbarProps) {
  return (
    <ListToolbar className={showSources ? "flex-wrap" : undefined}>
      <SearchField
        className={showSources ? "max-[680px]:max-w-none min-[681px]:flex-1" : undefined}
        aria-label="搜索我的简历"
        placeholder="搜索稿名或模板…"
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
      />
      {showSources && (
        <ToggleGroup
          spacing={1}
          type="single"
          value={source}
          onValueChange={(value) => {
            if (value) setSource(value);
          }}
          aria-label="保存位置"
          className="mr-auto"
        >
          <ToggleGroupItem className="mobile-control" value="all">
            全部
          </ToggleGroupItem>
          <ToggleGroupItem className="mobile-control" value="cloud">
            云端
          </ToggleGroupItem>
          <ToggleGroupItem className="mobile-control" value="local">
            本机
          </ToggleGroupItem>
        </ToggleGroup>
      )}
      <ToggleGroup
        spacing={1}
        type="single"
        value={layout}
        onValueChange={(v) => {
          if (v) setLayout(v);
        }}
        aria-label="稿件视图"
      >
        <ToggleGroupItem
          className="mobile-icon"
          value="grid"
          aria-label="卡片视图"
          title="卡片视图"
        >
          <LayoutGrid />
        </ToggleGroupItem>
        <ToggleGroupItem
          className="mobile-icon"
          value="list"
          aria-label="列表视图"
          title="列表视图"
        >
          <List />
        </ToggleGroupItem>
      </ToggleGroup>
    </ListToolbar>
  );
}
