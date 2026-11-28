// @ts-ignore
/* eslint-disable */
import { httpRequest as request } from "@/lib/api/http"

/** 通过只读分享 Token 获取公开简历 Returns a read-only shared resume when sharing is enabled and not deleted. GET /api/share/${param0} */
export async function getSharedResumeApiShareShareTokenGet(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.getSharedResumeApiShareShareTokenGetParams
    ,
  options ?: {[key: string]: any}
) {
  const { 'share_token': param0, 
  ...queryParams
  } = params;
  return request<API.PublicSharedResumeResponse>(`/api/share/${param0}`, {
  method: 'GET',
    params: {...queryParams,},
    ...(options || {}),
  });
}

