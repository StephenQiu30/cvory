// @ts-ignore
/* eslint-disable */
import { request } from "@/lib/request";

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
