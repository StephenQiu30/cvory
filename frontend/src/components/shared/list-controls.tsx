import type { ComponentProps, ReactNode } from "react";
import { Search, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { cn } from "@/lib/utils";
import { EmptyState } from "./feedback";

export function ListToolbar({
  children,
  onSearch,
  className,
}: {
  className?: string;
  children: ReactNode;
  onSearch?: () => void;
}) {
  return (
    <form
      role="search"
      className={cn(
        "flex items-center gap-2 max-[821px]:[&_button]:min-h-11 max-[821px]:[&_button]:min-w-11",
        onSearch ? "flex-wrap" : "justify-between",
        className
      )}
      onSubmit={(event) => {
        event.preventDefault();
        onSearch?.();
      }}
    >
      {children}
    </form>
  );
}

export function SearchField({
  className,
  ...props
}: Omit<ComponentProps<typeof InputGroupInput>, "type">) {
  return (
    <InputGroup className={cn("max-w-md max-[821px]:min-h-11", className)}>
      <InputGroupInput {...props} type="search" />
      <InputGroupAddon align="inline-start">
        <Search aria-hidden />
      </InputGroupAddon>
    </InputGroup>
  );
}

export function NoResults({ title, onClear }: { title: string; onClear: () => void }) {
  return (
    <EmptyState icon={SearchX} title={title}>
      <Button type="button" variant="outline" size="sm" onClick={onClear}>
        清除筛选
      </Button>
    </EmptyState>
  );
}
