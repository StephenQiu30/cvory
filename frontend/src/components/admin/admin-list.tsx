"use client";
import { ReloadAction } from "@/components/shared/notifications";
import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import { LoadingState } from "@/components/shared/feedback";
import { FieldSelect } from "@/components/shared/form-controls";
import { ListToolbar, SearchField, NoResults } from "@/components/shared/list-controls";
import { SelectItem } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { AdminSection } from "./admin-layout";
import { useAdminData } from "./use-admin-data";

const pageSize = 20;
type Query = { page: number; search: string };
type Page = { total: number };

export function ListFilter<T extends string>({
  label,
  value,
  options,
  onChange,
  icon = false,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (next: T) => void;
  icon?: boolean;
}) {
  return (
    <FieldSelect
      value={value}
      onValueChange={(v) => onChange(v as T)}
      label={label}
      className="w-fit max-sm:grow max-sm:basis-28 max-sm:gap-1 max-sm:px-2"
      icon={icon ? <SlidersHorizontal aria-hidden className="hidden sm:block" /> : undefined}
    >
      {Object.entries<string>(options).map(([key, title]) => (
        <SelectItem key={key} value={key}>
          {title}
        </SelectItem>
      ))}
    </FieldSelect>
  );
}

export function AdminList<Q extends Query, T extends Page>({
  title,
  unit,
  placeholder,
  initial,
  defaults,
  loader,
  filters,
  children,
}: {
  title: string;
  unit: string;
  placeholder: string;
  initial: Q;
  defaults?: Q;
  loader: (query: Q, options: { signal: AbortSignal }) => Promise<T>;
  filters: (query: Q, change: (next: Partial<Q>) => void) => ReactNode;
  children: (data: T, refresh: () => void, focusSearch: () => void) => ReactNode;
}) {
  const { query, load, data, pending, error, refresh } = useAdminData(loader, initial);
  const searchId = useId();
  const [text, setText] = useState(initial.search);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));
  useEffect(() => {
    if (data && query.page > pages) load({ ...query, page: pages });
  }, [data, query, pages, load]);
  function change(patch?: Partial<Q>) {
    load({ ...query, ...patch, search: text.trim(), page: 1 });
  }
  function clear() {
    const next = defaults ?? initial;
    setText(next.search);
    load(next);
  }
  return (
    <AdminSection
      pending={pending}
      onRefresh={refresh}
      count={data ? `共 ${data.total} ${unit}` : undefined}
    >
      <ListToolbar onSearch={() => change()}>
        <SearchField
          className="min-w-36 flex-1 max-sm:max-w-none"
          id={searchId}
          name="search"
          aria-label={placeholder}
          maxLength={255}
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (!e.target.value && query.search) load({ ...query, search: "", page: 1 });
          }}
        />
        <Button type="submit">搜索</Button>
        <div className="flex w-full flex-wrap gap-2 sm:contents">{filters(query, change)}</div>
      </ListToolbar>
      {error ? (
        <ReloadAction subject={title} onRetry={refresh} />
      ) : !data ? (
        <LoadingState label={`正在读取${title}`} />
      ) : !data.total ? (
        <NoResults title={`没有匹配的${title}`} onClear={clear} />
      ) : (
        <>
          {children(data, refresh, () => document.getElementById(searchId)?.focus())}
          {pages > 1 && (
            <div className="text-muted-foreground flex items-center justify-end gap-3 text-xs tabular-nums">
              <Button
                variant="outline"
                size="icon-sm"
                className="max-[821px]:size-11"
                aria-label="上一页"
                disabled={query.page === 1}
                onClick={() => load({ ...query, page: query.page - 1 })}
              >
                <ChevronLeft />
              </Button>
              {query.page} / {pages}
              <Button
                variant="outline"
                size="icon-sm"
                className="max-[821px]:size-11"
                aria-label="下一页"
                disabled={query.page >= pages}
                onClick={() => load({ ...query, page: query.page + 1 })}
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </>
      )}
    </AdminSection>
  );
}
