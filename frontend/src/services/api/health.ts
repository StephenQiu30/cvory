// @ts-ignore
/* eslint-disable */
import { httpRequest as request } from "@/lib/api/http"

/** Service liveness check Returns static liveness status and active contract version. GET /api/health */
export async function getHealthApiHealthGet(
  options ?: {[key: string]: any}
) {
  return request<API.HealthResponse>('/api/health', {
  method: 'GET',
    ...(options || {}),
  });
}

/** Service readiness check (PostgreSQL + Redis) Probes host PostgreSQL and Redis reachability. GET /api/health/ready */
export async function getReadinessApiHealthReadyGet(
  options ?: {[key: string]: any}
) {
  return request<API.ReadinessResponse>('/api/health/ready', {
  method: 'GET',
    ...(options || {}),
  });
}

