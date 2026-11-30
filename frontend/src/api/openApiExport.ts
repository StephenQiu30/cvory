// @ts-ignore
/* eslint-disable */
import { request } from "@/lib/request"

/** 将当前简历导出为可编辑的 Word 文档 POST /api/export/docx */
export async function exportSnapshotDocxApiExportDocxPost(body: API.ExportSnapshotPdfRequest,
  options ?: {[key: string]: any}
) {
  return request<string>('/api/export/docx', {
  method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}

/** 将当前简历导出为 A4 PDF POST /api/export/pdf */
export async function exportSnapshotPdfApiExportPdfPost(body: API.ExportSnapshotPdfRequest,
  options ?: {[key: string]: any}
) {
  return request<string>('/api/export/pdf', {
  method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}

/** 将当前简历导出为 PNG，多页打包为 ZIP POST /api/export/png */
export async function exportSnapshotPngApiExportPngPost(body: API.ExportSnapshotPdfRequest,
  options ?: {[key: string]: any}
) {
  return request<string>('/api/export/png', {
  method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}

/** 将云端简历导出为可编辑的 Word 文档 POST /api/resumes/${param0}/export/docx */
export async function exportSavedResumeDocxApiResumesResumeIdExportDocxPost(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.exportSavedResumeDocxApiResumesResumeIdExportDocxPostParams
    ,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0,
  ...queryParams
  } = params;
  return request<string>(`/api/resumes/${param0}/export/docx`, {
  method: 'POST',
    params: {...queryParams,},
    ...(options || {}),
  });
}

/** 将云端简历导出为 A4 PDF POST /api/resumes/${param0}/export/pdf */
export async function exportSavedResumePdfApiResumesResumeIdExportPdfPost(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.exportSavedResumePdfApiResumesResumeIdExportPdfPostParams
    ,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0, 
  ...queryParams
  } = params;
  return request<string>(`/api/resumes/${param0}/export/pdf`, {
  method: 'POST',
    params: {...queryParams,},
    ...(options || {}),
  });
}

/** 将云端简历导出为 PNG，多页打包为 ZIP POST /api/resumes/${param0}/export/png */
export async function exportSavedResumePngApiResumesResumeIdExportPngPost(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.exportSavedResumePngApiResumesResumeIdExportPngPostParams
    ,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0,
  ...queryParams
  } = params;
  return request<string>(`/api/resumes/${param0}/export/png`, {
  method: 'POST',
    params: {...queryParams,},
    ...(options || {}),
  });
}

