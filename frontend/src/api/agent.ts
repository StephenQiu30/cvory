// @ts-ignore
/* eslint-disable */
import { request } from "@/lib/request";

/** 核对辅助用途、选段和费用，暂不调用模型 POST /api/agent/consents */
export async function previewAgent(body: API.AgentInput, options?: { [key: string]: any }) {
  return request<API.AgentConsent>("/api/agent/consents", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 找回本人未过期的辅助任务 GET /api/agent/runs */
export async function listAgentRuns(options?: { [key: string]: any }) {
  return request<API.AgentRunList>("/api/agent/runs", {
    method: "GET",
    ...(options || {}),
  });
}

/** 确认一次辅助请求 POST /api/agent/runs */
export async function submitAgent(body: API.AgentSubmit, options?: { [key: string]: any }) {
  return request<any>("/api/agent/runs", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 读取授权内的辅助结果 GET /api/agent/runs/${param0} */
export async function readAgentRun(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.readAgentRunParams,
  options?: { [key: string]: any }
) {
  const { run_id: param0, ...queryParams } = params;
  return request<API.AgentRun>(`/api/agent/runs/${param0}`, {
    method: "GET",
    params: { ...queryParams },
    ...(options || {}),
  });
}

/** 撤回授权并清理临时材料 DELETE /api/agent/runs/${param0} */
export async function revokeAgentRun(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.revokeAgentRunParams,
  options?: { [key: string]: any }
) {
  const { run_id: param0, ...queryParams } = params;
  return request<any>(`/api/agent/runs/${param0}`, {
    method: "DELETE",
    params: { ...queryParams },
    ...(options || {}),
  });
}
