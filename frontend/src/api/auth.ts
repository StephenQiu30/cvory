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

/** 发送邮箱登录验证码（网易 163 邮箱 SMTP） Sends a 6-digit OTP code with per-email and per-IP Redis rate limits. POST /api/auth/otp/send */
export async function sendOtpApiAuthOtpSendPost(
  body: API.SendOtpRequest,
  options?: { [key: string]: any }
) {
  return request<API.SendOtpResponse>("/api/auth/otp/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 校验邮箱验证码并签发无状态 JWT Access/Refresh Token Verifies a single-use OTP code and returns stateless JWT tokens. POST /api/auth/otp/verify */
export async function verifyOtpApiAuthOtpVerifyPost(
  body: API.VerifyOtpRequest,
  options?: { [key: string]: any }
) {
  return request<API.AuthTokensResponse>("/api/auth/otp/verify", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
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
