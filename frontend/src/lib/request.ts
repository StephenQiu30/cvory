import axios, { type AxiosRequestConfig } from "axios";

const rawApiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:3001/api";
// @umijs/openapi generates paths prefixed with `/api/...` from FastAPI's OpenAPI schema,
// so Axios baseURL must be the backend origin without a trailing `/api`.
const backendOrigin = rawApiBase.replace(/\/api\/?$/, "").replace(/\/$/, "");
const AUTH_STORAGE_KEY = "cvory:v1:auth";

export interface AuthSession {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly user: {
    readonly id: string;
    readonly email: string;
  };
}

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

export function getStoredAuthSession(): AuthSession | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function setStoredAuthSession(session: AuthSession | null): void {
  if (typeof window === "undefined") {
    return;
  }
  if (!session) {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } else {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  }
}

export const httpClient = axios.create({
  baseURL: backendOrigin,
  timeout: 30_000,
});

export function getExportErrorMessage(error: unknown): string {
  return axios.isAxiosError(error) && error.response?.status === 424
    ? "当前头像无法载入。请稍后重试，或由简历作者更换头像后导出。"
    : "简历暂时无法导出，请稍后重试。";
}

let refreshInFlight: Promise<AuthSession | null> | null = null;

async function refreshAuthSession(): Promise<AuthSession | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }
  const current = getStoredAuthSession();
  if (!current?.refresh_token) {
    return null;
  }
  refreshInFlight = axios
    .post<AuthSession>(`${backendOrigin}/api/auth/refresh`, {
      refresh_token: current.refresh_token,
    })
    .then((res) => {
      setStoredAuthSession(res.data);
      return res.data;
    })
    .catch(() => {
      setStoredAuthSession(null);
      return null;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

httpClient.interceptors.request.use((config) => {
  const session = getStoredAuthSession();
  if (session?.access_token) {
    config.headers.Authorization = `Bearer ${session.access_token}`;
  }
  return config;
});

httpClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalConfig = error?.config as
      | (AxiosRequestConfig & { _retried?: boolean })
      | undefined;
    const statusCode = error?.response?.status as number | undefined;
    const url = originalConfig?.url ?? "";

    if (
      statusCode === 401 &&
      originalConfig &&
      !originalConfig._retried &&
      !url.includes("/api/auth/refresh") &&
      !url.includes("/api/auth/otp/")
    ) {
      originalConfig._retried = true;
      const nextSession = await refreshAuthSession();
      if (nextSession?.access_token) {
        originalConfig.headers = {
          ...originalConfig.headers,
          Authorization: `Bearer ${nextSession.access_token}`,
        };
        return httpClient.request(originalConfig);
      }
    }

    if (statusCode === 409) {
      const detail = (
        error?.response?.data as {
          detail?: { message?: string; current_version?: number; updated_at?: string };
        }
      )?.detail;
      return Promise.reject(
        new VersionConflictError(
          detail?.message ?? "该简历已在另一台设备更新，请先拉取最新版本",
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
export async function request<TResponse>(
  url: string,
  config?: RequestOptions
): Promise<TResponse> {
  const { requestType, headers, ...rest } = config ?? {};
  const mergedHeaders =
    requestType === "form"
      ? { ...headers, "Content-Type": "multipart/form-data" }
      : headers;
  const response = await httpClient.request<TResponse>({
    url,
    ...rest,
    headers: mergedHeaders,
  });
  return response.data;
}
