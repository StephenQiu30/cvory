"use client";
import { Text } from "@/components/ui/typeset";
import { IconButton } from "@/components/shared/icon-button";
import { useRef } from "react";
import { Link2Off } from "lucide-react";
import { queryAdminResumes, revokeAdminShare } from "@/api/admin";
import { ManagementTable } from "@/components/layout/management-table";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { Timestamp } from "@/components/shared/timestamp";
import { StatusBadge } from "./status-badge";

import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";
import { AdminList, ListFilter } from "./admin-list";
import { useAdminAction } from "./use-admin-data";
import { templateName } from "./labels";

const defaults: API.AdminResumeQuery = { page: 1, search: "", filter: "all" };
const templates = {
  all: "全部模板",
  ...Object.fromEntries(RESUME_TEMPLATE_PRESETS.map((t) => [t.id, t.name])),
};
const templateId = (id?: string) => RESUME_TEMPLATE_PRESETS.find((item) => item.id === id)?.id;

function RevokeButton({
  resume,
  refresh,
  focusSearch,
}: {
  resume: API.AdminResume;
  refresh: () => void;
  focusSearch: () => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const { selection, select, dialog } = useAdminAction<API.AdminResume>(
    ({ id, updated_at }) => revokeAdminShare({ id, updated_at }),
    refresh
  );
  return (
    <>
      <IconButton
        ref={trigger}

        label={`撤销分享 ${resume.id}`}
        title="撤销分享"
        onClick={() => select(resume)}
      >
        <Link2Off />
      </IconButton>
      {selection && (
        <ConfirmDialog
          {...dialog}
          title="撤销分享"
          confirmLabel="撤销分享"
          destructive
          description={`${resume.owner} 的公开链接将永久失效，简历仍保留在原账号。`}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (trigger.current?.isConnected) trigger.current.focus();
            else focusSearch();
          }}
        />
      )}
    </>
  );
}

export function ResumeManagement({ template, filter }: { template?: string; filter?: string }) {
  const selected = templateId(template);
  const initial: API.AdminResumeQuery = {
    ...defaults,
    template_id: selected,
    filter: filter === "shared" ? "shared" : filter === "active" || selected ? "active" : "all",
  };
  return (
    <AdminList
      key={initial.filter + (selected ?? "")}
      title="简历"
      unit="份"
      placeholder="搜索邮箱或简历 ID"
      initial={initial}
      defaults={defaults}
      loader={queryAdminResumes}
      filters={(query, change) => (
        <>
          <ListFilter
            icon
            label="分享状态"
            value={query.filter}
            options={{
              all: "全部状态",
              active: "在线",
              shared: "公开",
              private: "私有",
              deleted: "已删除",
            }}
            onChange={(filter) => change({ filter })}
          />
          <ListFilter<string>
            label="筛选模板"
            value={query.template_id ?? "all"}
            options={templates}
            onChange={(value) => change({ template_id: templateId(value) })}
          />
        </>
      )}
    >
      {({ resumes }, refresh, focusSearch) => (
        <ManagementTable label="简历与分享">
          <TableHeader>
            <TableRow>
              <TableHead>所属用户</TableHead>
              <TableHead className="hidden sm:table-cell">模板</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="hidden lg:table-cell">创建时间</TableHead>
              <TableHead className="hidden md:table-cell">最近更新</TableHead>
              <TableHead className="text-center">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {resumes.map((resume) => (
              <TableRow key={resume.id}>
                <TableCell className="w-full max-w-0 sm:w-1/3">
                  <div className="flex flex-col gap-0.5 py-0.5">
                    <Text as="span" medium className="break-all whitespace-normal">
                      {resume.owner}
                    </Text>
                    <Text as="span" muted size="xs" className="truncate" title={resume.id}>
                      {resume.id}
                    </Text>
                    <Text as="span" muted size="xs" className="sm:hidden">
                      {templateName(resume.template_id)}
                    </Text>
                    <Text as="span" size="xs" className="md:hidden">
                      <Timestamp value={resume.updated_at} />
                    </Text>
                  </div>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  {templateName(resume.template_id)}
                </TableCell>
                <TableCell>
                  <StatusBadge state={resume.state} />
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <Timestamp value={resume.created_at} />
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <Timestamp value={resume.updated_at} />
                </TableCell>
                <TableCell className="text-muted-foreground text-center">
                  {resume.state === "shared" ? (
                    <RevokeButton resume={resume} refresh={refresh} focusSearch={focusSearch} />
                  ) : (
                    "—"
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ManagementTable>
      )}
    </AdminList>
  );
}
