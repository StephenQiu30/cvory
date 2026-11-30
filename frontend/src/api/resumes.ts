// @ts-ignore
/* eslint-disable */
import { request } from "@/lib/request"

/** 获取当前账号下的活跃岗位简历列表 Lists active resumes for the authenticated user ordered by recent edit. GET /api/resumes */
export async function listResumesApiResumesGet(
  options ?: {[key: string]: any}
) {
  return request<API.ResumeListResponse>('/api/resumes', {
  method: 'GET',
    ...(options || {}),
  });
}

/** 新建岗位简历稿件 Creates a new resume under the single active contract. POST /api/resumes */
export async function createResumeApiResumesPost(body: API.CreateResumeRequest,
  options ?: {[key: string]: any}
) {
  return request<API.ResumeDetailResponse>('/api/resumes', {
  method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}

/** 获取指定简历完整内容 Returns full JSONB resume content and current optimistic lock version. GET /api/resumes/${param0} */
export async function getResumeDetailApiResumesResumeIdGet(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.getResumeDetailApiResumesResumeIdGetParams
    ,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0, 
  ...queryParams
  } = params;
  return request<API.ResumeDetailResponse>(`/api/resumes/${param0}`, {
  method: 'GET',
    params: {...queryParams,},
    ...(options || {}),
  });
}

/** 防抖自动保存简历（带版本号乐观锁） Saves resume content atomically if expected_version matches current version. PUT /api/resumes/${param0} */
export async function saveResumeApiResumesResumeIdPut(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.saveResumeApiResumesResumeIdPutParams
    ,body: API.SaveResumeRequest,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0, 
  ...queryParams
  } = params;
  return request<API.ResumeDetailResponse>(`/api/resumes/${param0}`, {
  method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    params: {...queryParams,},
    data: body,
    ...(options || {}),
  });
}

/** 软删除岗位简历（同时失效公开分享） Soft-deletes a resume and disables its share link. DELETE /api/resumes/${param0} */
export async function deleteResumeApiResumesResumeIdDelete(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.deleteResumeApiResumesResumeIdDeleteParams
    ,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0, 
  ...queryParams
  } = params;
  return request<API.DeleteResumeResponse>(`/api/resumes/${param0}`, {
  method: 'DELETE',
    params: {...queryParams,},
    ...(options || {}),
  });
}

/** 复制为独立岗位简历副本 Creates an independent copy of an existing resume with a new document ID. POST /api/resumes/${param0}/duplicate */
export async function duplicateResumeApiResumesResumeIdDuplicatePost(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.duplicateResumeApiResumesResumeIdDuplicatePostParams
    ,body: API.DuplicateResumeRequest,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0, 
  ...queryParams
  } = params;
  return request<API.ResumeDetailResponse>(`/api/resumes/${param0}/duplicate`, {
  method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    params: {...queryParams,},
    data: body,
    ...(options || {}),
  });
}

/** 导出简历结构化 JSON 备份 Exports the resume in the portable single-contract JSON backup format. GET /api/resumes/${param0}/export/json */
export async function exportResumeJsonApiResumesResumeIdExportJsonGet(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.exportResumeJsonApiResumesResumeIdExportJsonGetParams
    ,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0, 
  ...queryParams
  } = params;
  return request<API.ResumeJsonExportPayload>(`/api/resumes/${param0}/export/json`, {
  method: 'GET',
    params: {...queryParams,},
    ...(options || {}),
  });
}

/** 开启或关闭在线只读分享链接 Enables or disables the read-only public share link for a resume. PATCH /api/resumes/${param0}/share */
export async function toggleShareApiResumesResumeIdSharePatch(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.toggleShareApiResumesResumeIdSharePatchParams
    ,body: API.ToggleShareRequest,
  options ?: {[key: string]: any}
) {
  const { 'resume_id': param0, 
  ...queryParams
  } = params;
  return request<API.ToggleShareResponse>(`/api/resumes/${param0}/share`, {
  method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    params: {...queryParams,},
    data: body,
    ...(options || {}),
  });
}

/** 幂等认领单份游客本机草稿至当前账号 Idempotently claims a guest local draft using (user_id, client_draft_id). POST /api/resumes/claim */
export async function claimGuestDraftApiResumesClaimPost(body: API.ClaimResumeRequest,
  options ?: {[key: string]: any}
) {
  return request<API.ClaimResumeResponse>('/api/resumes/claim', {
  method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...(options || {}),
  });
}

/** 从简历文件提取可编辑正文 Extracts text for a local draft without signing in or storing the file. POST /api/resumes/import */
export async function importResumeContentApiResumesImportPost(body: API.BodyImportResumeContentApiResumesImportPost,
  options ?: {[key: string]: any}
) {
  const formData = new FormData();

  Object.keys(body).forEach(ele => {

    const item = (body as any)[ele];

    if (item !== undefined && item !== null) {

      if (typeof item === 'object' && !(item instanceof File)) {
        if (item instanceof Array) {
          item.forEach((f) => formData.append(ele, f || ''));
        } else {
          formData.append(ele, new Blob([JSON.stringify(item)], {type: 'application/json'}));
        }
      } else {
        formData.append(ele, item);
      }

    }
  });

  return request<API.ResumeImportResponse>('/api/resumes/import', {
  method: 'POST',
    data: formData,
    requestType: 'form',
    ...(options || {}),
  });
}

