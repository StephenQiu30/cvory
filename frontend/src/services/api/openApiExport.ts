// @ts-ignore
/* eslint-disable */
import { httpRequest as request } from "@/lib/api/http"

/** 导出任意前端简历快照为与预览 100% 一致的 A4 PDF（支持游客直接导出） Renders a submitted current-contract resume snapshot to A4 PDF via Playwright. POST /api/export/pdf */
export async function exportSnapshotPdfApiExportPdfPost(body: API.ExportSnapshotPdfRequest,
  options ?: {[key: string]: any}
) {
  return request<any>('/api/export/pdf', {
  method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}

/** 导出指定云端简历为 A4 PDF Exports an authenticated user's persisted resume to A4 PDF. POST /api/resumes/${param0}/export/pdf */
export async function exportSavedResumePdfApiResumesResumeIdExportPdfPost(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.exportSavedResumePdfApiResumesResumeIdExportPdfPostParams
    ,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0, 
  ...queryParams
  } = params;
  return request<any>(`/api/resumes/${param0}/export/pdf`, {
  method: 'POST',
    params: {...queryParams,},
    ...(options || {}),
  });
}

