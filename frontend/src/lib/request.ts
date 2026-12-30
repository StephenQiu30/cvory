import { withDraftWrite } from "./storage/draft-cache";
import axios, { type AxiosRequestConfig } from "axios";

import { getStoredAuthSession, setStoredAuthSession, type AuthSession } from "./auth-session";
export { getStoredAuthSession, setStoredAuthSession, type AuthSession } from "./auth-session";

const rawApiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:3001/api";
// @umijs/openapi generates paths prefixed with `/api/...` from the OpenAPI contract,
// so Axios baseURL must be the backend origin without a trailing `/api`.
const backendOrigin = rawApiBase.replace(/\/api\/?$/, "").replace(/\/$/, "");
export class VersionConflictError extends Error {
  readonly currentVersion: number;
  readonly updatedAt: string;

  constructor(message: string, currentVersion: number, updatedAt: string) {
    super(message);
    this.name = "VersionConflictError";
    this.currentVersion = currentVersion;
    this.updatedAt = updatedAt;
  }
}

export const httpClient = axios.create({
  baseURL: backendOrigin,
  timeout: 30_000,
});

export function isSharingPaused(error: unknown): boolean {
  return (
    axios.isAxiosError(error) &&
    error.response?.status === 503 &&
    error.response.data?.detail === "公开分享已暂停"
  );
}

export async function getExportErrorMessage(error: unknown): Promise<string> {
  if (axios.isAxiosError(error) && error.response?.status === 503) {
    const body: unknown = error.response.data;
    if (body instanceof Blob && body.size < 4096) {
      try {
        const payload: unknown = JSON.parse(await body.text());
        if (
          payload &&
          typeof payload === "object" &&
          "detail" in payload &&
          payload.detail === "成品导出已暂停"
        )
          return "成品导出已暂停，请稍后重试。";
      } catch {
        // A proxy can send an HTML error page instead of the API envelope.
      }
    }
    return "导出服务暂不可用，请稍后重试。";
  }

  return axios.isAxiosError(error) && error.response?.status === 424
    ? "当前头像无法载入。请稍后重试，或由简历作者更换头像后导出。"
    : "简历暂时无法导出，请稍后重试。";
}

const refreshRequests = new Map<string, Promise<AuthSession | null>>();

function refreshAuthSession(current: AuthSession): Promise<AuthSession | null> {
  const token = current.refresh_token;
  const existing = refreshRequests.get(token);
  if (existing) return existing;
  const rotate = async () => {
    const active = getStoredAuthSession();
    if (active?.user.id !== current.user.id) return null;
    if (active.refresh_token !== token) return active;
    try {
      const { data } = await axios.post<AuthSession>(
        `${backendOrigin}/api/auth/refresh`,
        { refresh_token: token },
        { timeout: 30_000 }
      );
      if (getStoredAuthSession()?.refresh_token !== token) return null;
      setStoredAuthSession(data);
      return data;
    } catch (error) {
      if (
        axios.isAxiosError(error) &&
        error.response?.status === 401 &&
        getStoredAuthSession()?.refresh_token === token
      )
        await withDraftWrite(() => {
          if (getStoredAuthSession()?.refresh_token === token) setStoredAuthSession(null, true);
        });
      return null;
    }
  };
  // The server rotates refresh tokens once. Share the rotation across browser tabs.
  const run = async (): Promise<AuthSession | null> => {
    if (globalThis.navigator?.locks)
      return await navigator.locks.request("cvory:refresh-session", rotate);
    return rotate();
  };
  const pending = run().finally(() => refreshRequests.delete(token));
  refreshRequests.set(token, pending);
  return pending;
}

httpClient.interceptors.request.use(
  (config) => {
    const session = getStoredAuthSession();
    if (session?.access_token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${session.access_token}`;
      Object.assign(config, { _ownerId: session.user.id });
    }
    return config;
  },
  undefined,
  { synchronous: true }
);

httpClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalConfig = error?.config as
      (AxiosRequestConfig & { _retried?: boolean; _ownerId?: string }) | undefined;
    const statusCode = error?.response?.status as number | undefined;
    const url = originalConfig?.url ?? "";

    if (
      statusCode === 401 &&
      originalConfig &&
      !originalConfig._retried &&
      !url.includes("/api/auth/refresh") &&
      !url.includes("/api/auth/password/") &&
      !url.includes("/api/auth/oauth/")
    ) {
      originalConfig._retried = true;
      const current = getStoredAuthSession();
      if (!current || originalConfig._ownerId !== current.user.id) throw error;
      const nextSession =
        originalConfig.headers?.Authorization === `Bearer ${current.access_token}`
          ? await refreshAuthSession(current)
          : current;
      if (nextSession && getStoredAuthSession()?.access_token === nextSession.access_token) {
        if (url === "/api/auth/logout")
          originalConfig.data = { refresh_token: nextSession.refresh_token };
        originalConfig.headers = {
          ...originalConfig.headers,
          Authorization: `Bearer ${nextSession.access_token}`,
        };
        return httpClient.request(originalConfig);
      }
    }

    if (statusCode === 409 && url.startsWith("/api/resumes")) {
      const detail = (
        error?.response?.data as {
          detail?: { message?: string; current_version?: number; updated_at?: string };
        }
      )?.detail;
      return Promise.reject(
        new VersionConflictError(
          detail?.message ?? "该简历已在另一台设备更新，请先读取云端稿",
          detail?.current_version ?? 1,
          detail?.updated_at ?? new Date().toISOString()
        )
      );
    }

    return Promise.reject(error);
  }
);

export type RequestOptions = AxiosRequestConfig & {
  requestType?: "form" | "json";
};

/**
 * Unified Axios request adapter consumed by @umijs/openapi generated services.
 */
export async function request<TResponse>(url: string, config?: RequestOptions): Promise<TResponse> {
  const { requestType, headers, ...rest } = config ?? {};
  const mergedHeaders =
    requestType === "form" ? { ...headers, "Content-Type": "multipart/form-data" } : headers;
  const response = await httpClient.request<TResponse>({
    url,
    ...rest,
    headers: mergedHeaders,
  });
  return response.data;
}
