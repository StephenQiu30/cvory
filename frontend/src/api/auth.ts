// @ts-ignore
/* eslint-disable */
import { request } from "@/lib/request";

/** 退出登录并拉黑当前 JWT Revokes current access token and optional refresh token in Redis. POST /api/auth/logout */
export async function logoutApiAuthLogoutPost(
  body: API.LogoutRequest,
  options?: { [key: string]: any }
) {
  return request<API.LogoutResponse>("/api/auth/logout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 获取当前登录用户信息 Returns the authenticated user's profile. GET /api/auth/me */
export async function getMeApiAuthMeGet(options?: { [key: string]: any }) {
  return request<API.AuthUserResponse>("/api/auth/me", {
    method: "GET",
    ...(options || {}),
  });
}

/** 编辑我的账号资料 Update the signed-in user display name. PATCH /api/auth/me */
export async function updateProfile(body: API.UpdateProfile, options?: { [key: string]: any }) {
  return request<API.AuthUserResponse>("/api/auth/me", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 完成第三方登录 POST /api/auth/oauth/exchange */
export async function exchangeOauth(body: API.OAuthExchange, options?: { [key: string]: any }) {
  return request<API.AuthTokensResponse>("/api/auth/oauth/exchange", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 发起第三方授权 POST /api/auth/oauth/start */
export async function startOauth(body: API.OAuthStart, options?: { [key: string]: any }) {
  return request<API.OAuthChallenge>("/api/auth/oauth/start", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 使用邮箱和密码登录 POST /api/auth/password/login */
export async function loginPassword(
  body: API.PasswordCredentials,
  options?: { [key: string]: any }
) {
  return request<API.AuthTokensResponse>("/api/auth/password/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 注册账号并登录 POST /api/auth/password/register */
export async function registerPassword(
  body: API.PasswordCredentials,
  options?: { [key: string]: any }
) {
  return request<API.AuthTokensResponse>("/api/auth/password/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 查询已配置的第三方登录方式 GET /api/auth/providers */
export async function getAuthProviders(options?: { [key: string]: any }) {
  return request<API.AuthProviders>("/api/auth/providers", {
    method: "GET",
    ...(options || {}),
  });
}

/** 使用 Refresh Token 轮换新令牌对 Rotates refresh token and revokes the previous refresh JTI in Redis. POST /api/auth/refresh */
export async function refreshTokensApiAuthRefreshPost(
  body: API.RefreshTokenRequest,
  options?: { [key: string]: any }
) {
  return request<API.AuthTokensResponse>("/api/auth/refresh", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}
