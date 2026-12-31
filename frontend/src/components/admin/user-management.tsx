"use client";

import { Text } from "@/components/ui/typeset";
import { useRef } from "react";
import { manageUser, queryUsers } from "@/api/admin";
import {
  AccountAvatar,
  AccountMeta,
  ProviderLabel,
  RoleBadge,
} from "@/components/auth/account-identity";
import { ManagementTable } from "@/components/layout/management-table";
import { MoreActions } from "@/components/shared/action-menu";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { Timestamp } from "@/components/shared/timestamp";
import { StatusBadge } from "./status-badge";
import { TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import {
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { AdminList, ListFilter } from "./admin-list";
import { useAdminId } from "./admin-layout";
import { useAdminAction } from "./use-admin-data";
import { userActions as actions } from "./labels";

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
  return (
    <TableRow>
      <TableCell className="w-full max-w-0 sm:w-[40%]">
        <div className="flex items-center gap-2 sm:gap-3">
          <AccountAvatar email={user.email} className="hidden min-[370px]:flex" />
          <div className="min-w-0">
            <Text medium className="break-all whitespace-normal">
              {user.email}
            </Text>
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
        <StatusBadge state={user.disabled ? "disabled" : "active"} />
      </TableCell>
      <TableCell className="hidden lg:table-cell lg:pr-6">
        <Timestamp value={user.last_login_at} />
      </TableCell>
      <TableCell className="text-center">
        {owner === user.id ? (
          <Text as="span" muted size="xs">
            本人
          </Text>
        ) : (
          <UserMenu user={user} onSelect={onSelect} />
        )}
      </TableCell>
    </TableRow>
  );
}

function UserTable({
  users,
  refresh,
  focusSearch,
}: {
  users: API.ManagedUser[];
  refresh: () => void;
  focusSearch: () => void;
}) {
  const owner = useAdminId();
  const { selection, select, dialog } = useAdminAction<Selection>(
    ({ id, action }) => manageUser({ id, action }),
    refresh
  );
  return (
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
          {users.map((user) => (
            <UserRow key={user.id} user={user} owner={owner} onSelect={select} />
          ))}
        </TableBody>
      </ManagementTable>
      {selection && (
        <ConfirmDialog
          {...dialog}
          title={actions[selection.action].label}
          description={selection.email + " 的所有会话将失效。"}
          destructive={selection.action === "disable"}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (selection.trigger?.isConnected) selection.trigger.focus({ preventScroll: true });
            else focusSearch();
          }}
        />
      )}
    </>
  );
}

export function UserManagement() {
  return (
    <AdminList
      title="用户"
      unit="人"
      placeholder="搜索邮箱或用户 ID"
      initial={initialQuery}
      loader={queryUsers}
      filters={(query, change) => (
        <ListFilter
          label="筛选用户"
          icon
          value={query.filter ?? "all"}
          onChange={(filter) => change({ filter })}
          options={{
            all: "全部用户",
            admin: "管理员",
            user: "普通用户",
            active: "正常账号",
            disabled: "停用账号",
          }}
        />
      )}
    >
      {(data, refresh, focusSearch) => (
        <UserTable users={data.users} refresh={refresh} focusSearch={focusSearch} />
      )}
    </AdminList>
  );
}
