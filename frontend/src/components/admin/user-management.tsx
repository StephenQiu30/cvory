"use client";

import { PageHeader } from "@/components/layout/headings";
import { MoreActions } from "@/components/shared/action-menu";
import { ConfirmDialog, DialogPanel } from "@/components/shared/dialogs";
import { EmptyState, ErrorAlert, LoadingState } from "@/components/shared/feedback";
import { FieldSelect } from "@/components/shared/form-controls";
import { ListToolbar, SearchField, NoResults } from "@/components/shared/list-controls";
import { Timestamp } from "@/components/shared/timestamp";
import { SelectItem } from "@/components/ui/select";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  LogOut,
  RefreshCw,
  Shield,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  UserCheck,
} from "lucide-react";
import {
  AccountAvatar,
  AccountMeta,
  ProviderLabel,
  RoleBadge,
} from "@/components/auth/account-identity";
import { queryUsers, manageUser } from "@/api/admin";
import {
  getStoredAuthSession,
  getServerAuthSession,
  subscribeAuthSession,
} from "@/lib/auth-session";
import { ManagementTable } from "@/components/layout/management-table";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { PendingButton } from "@/components/shared/pending-button";
import { TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import {
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

const actions = {
  link: { label: "关联账号", icon: UserCheck },
  promote: { label: "设为管理员", icon: ShieldCheck },
  demote: { label: "设为普通用户", icon: ShieldOff },
  enable: { label: "启用账号", icon: UserCheck },
  disable: { label: "停用账号", icon: Ban },
  revoke: { label: "强制下线", icon: LogOut },
};
type Action = API.UserAction["action"];
type Selection = API.UserAction & { email: string; trigger: HTMLButtonElement | null };
const initialQuery: API.UserQuery = { search: "", page: 1, filter: "all" };

function UserMenu({
  user,
  onSelect,
}: {
  user: API.ManagedUser;
  onSelect: (selection: Selection) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  function item(action: Action) {
    const { label, icon: Icon } = actions[action];
    return (
      <DropdownMenuItem
        variant={action === "disable" ? "destructive" : "default"}
        onSelect={() =>
          onSelect({ id: user.id, email: user.email, action, trigger: trigger.current })
        }
      >
        <Icon />
        {label}
      </DropdownMenuItem>
    );
  }
  return (
    <MoreActions ref={trigger} label={"管理 " + user.email} title="管理用户">
      {!user.disabled && user.provider !== "legacy" && (
        <>
          <DropdownMenuGroup>
            {item(user.role === "admin" ? "demote" : "promote")}
            {item("revoke")}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
        </>
      )}
      <DropdownMenuGroup>{item(user.disabled ? "enable" : "disable")}</DropdownMenuGroup>
    </MoreActions>
  );
}

function UserRow({
  user,
  owner,
  onSelect,
}: {
  user: API.ManagedUser;
  owner: string;
  onSelect: (selection: Selection) => void;
}) {
  const Status = user.disabled ? Ban : CheckCircle2;
  return (
    <TableRow>
      <TableCell className="w-full max-w-0 sm:w-[40%]">
        <div className="flex items-center gap-2 sm:gap-3">
          <AccountAvatar email={user.email} className="hidden min-[370px]:flex" />
          <div className="min-w-0">
            <p className="font-medium break-all whitespace-normal">{user.email}</p>
            <div className="sm:hidden">
              <AccountMeta user={user} />
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="hidden sm:table-cell">
        <ProviderLabel provider={user.provider} />
      </TableCell>
      <TableCell className="hidden sm:table-cell sm:pr-6">
        <RoleBadge role={user.role} />
      </TableCell>
      <TableCell className="sm:pr-6">
        <Badge variant={user.disabled ? "destructive" : "secondary"}>
          <Status aria-hidden />
          {user.disabled ? "停用" : "正常"}
        </Badge>
      </TableCell>
      <TableCell className="hidden lg:table-cell lg:pr-6">
        <Timestamp value={user.last_login_at} />
      </TableCell>
      <TableCell className="text-center">
        {owner === user.id ? (
          <span className="text-muted-foreground text-xs">本人</span>
        ) : (
          <UserMenu user={user} onSelect={onSelect} />
        )}
      </TableCell>
    </TableRow>
  );
}

function Activity({ events }: { events: API.AdminEvent[] }) {
  if (!events.length) return <EmptyState icon={History} title="暂无操作" />;
  return (
    <ManagementTable label="最近操作">
      <TableHeader>
        <TableRow>
          <TableHead>操作</TableHead>
          <TableHead>用户</TableHead>
          <TableHead className="hidden md:table-cell">操作人</TableHead>
          <TableHead className="hidden lg:table-cell">时间</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {events.map(({ actor, target, created_at, action }, index) => {
          const { label, icon: Icon } = actions[action];
          return (
            <TableRow key={index}>
              <TableCell>
                <span className="inline-flex items-center gap-2">
                  <Icon className="text-muted-foreground hidden size-4 sm:block" />
                  {label}
                </span>
              </TableCell>
              <TableCell className="break-all whitespace-normal">
                {target}
                <p className="text-muted-foreground text-xs md:hidden">操作人 {actor}</p>
                <div className="text-xs lg:hidden">
                  <Timestamp value={created_at} />
                </div>
              </TableCell>
              <TableCell className="hidden break-all whitespace-normal md:table-cell">
                {actor}
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                <Timestamp value={created_at} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </ManagementTable>
  );
}

export function UserManagement() {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  if (session?.user.role !== "admin")
    return <EmptyState icon={Shield} title={session ? "仅管理员可访问" : "请使用管理员账号登录"} />;
  return <Directory key={session.user.id} owner={session.user.id} />;
}

function Directory({ owner }: { owner: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [data, setData] = useState<API.UserPage>();
  const [error, setError] = useState(false);
  const [selection, select] = useState<Selection | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    queryUsers(query, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (query.page > 1 && !result.users.length) {
          setQuery({ ...query, page: Math.max(1, Math.ceil(result.total / 20)) });
          return;
        }
        setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [query]);
  function load(next: API.UserQuery) {
    setError(false);
    setData(undefined);
    setQuery({ ...next });
  }
  async function confirm() {
    if (!selection || saving || getStoredAuthSession()?.user.id !== owner) return;
    setSaving(true);
    try {
      await manageUser({ id: selection.id, action: selection.action });
      select(null);
      load(query);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  const pending = !data && !error;
  const fallback = error ? (
    <ErrorAlert onRetry={() => load(query)}>用户列表加载失败</ErrorAlert>
  ) : (
    <LoadingState label="正在读取用户列表" />
  );
  return (
    <section className="flex min-w-0 flex-col gap-4" aria-labelledby="users-heading">
      <PageHeader
        id="users-heading"
        title="用户管理"
        count={data ? `共 ${data.total} 人` : undefined}
      >
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" disabled={!data}>
              <History data-icon="inline-start" />
              最近操作
            </Button>
          </DialogTrigger>
          <DialogPanel size="wide">
            <DialogHeader>
              <DialogTitle>最近操作</DialogTitle>
              <DialogDescription className="sr-only">最近十条账号管理记录</DialogDescription>
            </DialogHeader>
            {data && <Activity events={data.events} />}
          </DialogPanel>
        </Dialog>
      </PageHeader>
      <ListToolbar
        onSearch={() => load({ ...query, page: 1, search: search.current?.value.trim() ?? "" })}
      >
        <SearchField
          className="min-w-36 flex-1 max-sm:max-w-none max-sm:basis-full"
          ref={search}
          name="search"
          aria-label="邮箱或用户 ID"
          maxLength={255}
          placeholder="搜索邮箱或用户 ID"
          defaultValue={query.search}
          onChange={(e) => {
            if (!e.target.value && query.search) load({ ...query, search: "", page: 1 });
          }}
        />

        <FieldSelect
          value={query.filter}
          onValueChange={(value) =>
            load({
              search: search.current?.value.trim() ?? "",
              page: 1,
              filter: value as API.UserQuery["filter"],
            })
          }
          label="筛选用户"
          className="w-fit max-sm:flex-1"
          icon={<SlidersHorizontal aria-hidden />}
        >
          <SelectItem value="all">全部用户</SelectItem>
          <SelectItem value="admin">管理员</SelectItem>
          <SelectItem value="user">普通用户</SelectItem>
          <SelectItem value="active">正常账号</SelectItem>
          <SelectItem value="disabled">停用账号</SelectItem>
        </FieldSelect>
        <Button type="submit">搜索</Button>
        <PendingButton
          type="button"
          className="ml-auto"
          variant="outline"
          size="icon"
          aria-label="刷新"
          title="刷新"
          busy={pending}
          icon={<RefreshCw />}
          onClick={() => load(query)}
        />
      </ListToolbar>
      {!data ? (
        fallback
      ) : !data.users.length ? (
        <NoResults
          title="没有匹配的用户"
          onClear={() => {
            if (search.current) search.current.value = "";
            load(initialQuery);
          }}
        />
      ) : (
        <>
          <ManagementTable label="用户列表">
            <TableHeader>
              <TableRow>
                <TableHead>用户</TableHead>
                <TableHead className="hidden sm:table-cell">登录方式</TableHead>
                <TableHead className="hidden sm:table-cell">角色</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="hidden lg:table-cell">最近登录</TableHead>
                <TableHead className="text-center">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.users.map((user) => (
                <UserRow
                  key={user.id}
                  user={user}
                  owner={owner}
                  onSelect={(value) => {
                    setFailed(false);
                    select(value);
                  }}
                />
              ))}
            </TableBody>
          </ManagementTable>
          {data.total > 20 && (
            <div className="text-muted-foreground flex items-center justify-end gap-3 text-xs tabular-nums">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="上一页"
                disabled={query.page === 1}
                onClick={() => load({ ...query, page: query.page - 1 })}
              >
                <ChevronLeft />
              </Button>
              {query.page} / {Math.ceil(data.total / 20)}
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="下一页"
                disabled={query.page * 20 >= data.total}
                onClick={() => load({ ...query, page: query.page + 1 })}
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </>
      )}
      {selection && (
        <ConfirmDialog
          title={actions[selection.action].label}
          description={selection.email + " 的所有会话将失效。"}
          destructive={selection.action === "disable"}
          busy={saving}
          error={failed ? "操作失败，请刷新后重试" : undefined}
          onConfirm={confirm}
          onDismiss={() => select(null)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (selection.trigger?.isConnected) selection.trigger.focus({ preventScroll: true });
            else search.current?.focus();
          }}
        />
      )}
    </section>
  );
}
