// @ts-ignore
/* eslint-disable */
import { request } from "@/lib/request";

/** 分页查询管理、认证、业务和系统日志 POST /api/admin/logs/query */
export async function queryPlatformLogs(body: API.LogQuery, options?: { [key: string]: any }) {
  return request<API.LogPage>("/api/admin/logs/query", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 查询平台概览和模板使用量 GET /api/admin/overview */
export async function getAdminOverview(options?: { [key: string]: any }) {
  return request<API.AdminOverview>("/api/admin/overview", {
    method: "GET",
    ...(options || {}),
  });
}

/** 分页查询稿件元数据，不返回简历内容与分享口令 POST /api/admin/resumes/query */
export async function queryAdminResumes(
  body: API.AdminResumeQuery,
  options?: { [key: string]: any }
) {
  return request<API.AdminResumePage>("/api/admin/resumes/query", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 按更新时间撤销公开链接 POST /api/admin/resumes/revoke */
export async function revokeAdminShare(body: API.RevokeShare, options?: { [key: string]: any }) {
  return request<API.RevokeResult>("/api/admin/resumes/revoke", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 按修订号修改平台开关 POST /api/admin/settings/update */
export async function updatePlatformSetting(
  body: API.PlatformSetting,
  options?: { [key: string]: any }
) {
  return request<API.PlatformSetting>("/api/admin/settings/update", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 检查服务和平台开关 GET /api/admin/system */
export async function getSystemStatus(options?: { [key: string]: any }) {
  return request<API.SystemStatus>("/api/admin/system", {
    method: "GET",
    ...(options || {}),
  });
}

/** 管理用户角色、状态和会话 POST /api/admin/users/action */
export async function manageUser(body: API.UserAction, options?: { [key: string]: any }) {
  return request<API.ManagedUser>("/api/admin/users/action", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 分页查询用户和近期管理记录 POST /api/admin/users/query */
export async function queryUsers(body: API.UserQuery, options?: { [key: string]: any }) {
  return request<API.UserPage>("/api/admin/users/query", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}
