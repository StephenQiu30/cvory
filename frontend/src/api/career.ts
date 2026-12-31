// @ts-ignore
/* eslint-disable */
import { request } from "@/lib/request";

/** 查询本人渠道授权、岗位和动作记录 GET /api/career/boss */
export async function bossStatus(options?: { [key: string]: any }) {
  return request<API.BossStatus>("/api/career/boss", {
    method: "GET",
    ...(options || {}),
  });
}

/** 暂停、恢复、停止筛选、撤权或清理 POST /api/career/boss/control */
export async function controlBoss(body: API.BossControl, options?: { [key: string]: any }) {
  return request<API.BossStatus>("/api/career/boss/control", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 确认限定的渠道权限 POST /api/career/boss/grant */
export async function grantBoss(body: API.BossGrant, options?: { [key: string]: any }) {
  return request<API.BossStatus>("/api/career/boss/grant", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 核实本人已绑定的渠道账号与许可 POST /api/career/boss/offer */
export async function bossOffer(options?: { [key: string]: any }) {
  return request<API.BossOffer>("/api/career/boss/offer", {
    method: "POST",
    ...(options || {}),
  });
}

/** 复核收件方、内容、附件与费用 POST /api/career/boss/review */
export async function reviewBoss(body: API.BossSelection, options?: { [key: string]: any }) {
  return request<API.BossReview>("/api/career/boss/review", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 设置每日筛选时刻及期限 POST /api/career/boss/schedule */
export async function scheduleBoss(body: API.BossSchedule, options?: { [key: string]: any }) {
  return request<API.BossStatus>("/api/career/boss/schedule", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 逐项确认单岗或有限清单 POST /api/career/boss/submit */
export async function submitBoss(body: API.BossSubmit, options?: { [key: string]: any }) {
  return request<API.BossStatus>("/api/career/boss/submit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 按核对过的检索条件读取岗位 POST /api/career/boss/sync */
export async function syncBoss(body: API.BossSync, options?: { [key: string]: any }) {
  return request<API.BossStatus>("/api/career/boss/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 仅查询原动作的渠道事件 POST /api/career/boss/verify */
export async function verifyBoss(body: API.BossQuery, options?: { [key: string]: any }) {
  return request<API.BossStatus>("/api/career/boss/verify", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 按已核对的版本创建独立岗位副本 POST /api/career/copies */
export async function createCareerCopy(body: API.CareerCopy, options?: { [key: string]: any }) {
  return request<API.CareerDocument>("/api/career/copies", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 仅替换副本中的指定文本片段 PATCH /api/career/copies/${param0} */
export async function editCareerCopy(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.editCareerCopyParams,
  body: API.CareerEdit,
  options?: { [key: string]: any }
) {
  const { resume_id: param0, ...queryParams } = params;
  return request<API.CareerDocument>(`/api/career/copies/${param0}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    params: { ...queryParams },
    data: body,
    ...(options || {}),
  });
}

/** 查看可选择的已保存简历文本 GET /api/career/documents/${param0} */
export async function careerDocument(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.careerDocumentParams,
  options?: { [key: string]: any }
) {
  const { resume_id: param0, ...queryParams } = params;
  return request<API.CareerDocument>(`/api/career/documents/${param0}`, {
    method: "GET",
    params: { ...queryParams },
    ...(options || {}),
  });
}

/** 查看本人的机会记录与允许的保留期 GET /api/career/records */
export async function listCareerRecords(options?: { [key: string]: any }) {
  return request<API.CareerRecords>("/api/career/records", {
    method: "GET",
    ...(options || {}),
  });
}

/** 主动留存本次材料与约定 POST /api/career/records */
export async function saveCareerRecord(body: API.CareerCreate, options?: { [key: string]: any }) {
  return request<API.CareerRecord>("/api/career/records", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    data: body,
    ...(options || {}),
  });
}

/** 按版本删除本次材料和快照 DELETE /api/career/records/${param0} */
export async function deleteCareerRecord(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.deleteCareerRecordParams,
  options?: { [key: string]: any }
) {
  const { record_id: param0, ...queryParams } = params;
  return request<any>(`/api/career/records/${param0}`, {
    method: "DELETE",
    params: {
      ...queryParams,
    },
    ...(options || {}),
  });
}

/** 补记跟进、暂停或移除快照 PATCH /api/career/records/${param0} */
export async function updateCareerRecord(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.updateCareerRecordParams,
  body: API.CareerUpdate,
  options?: { [key: string]: any }
) {
  const { record_id: param0, ...queryParams } = params;
  return request<API.CareerRecord>(`/api/career/records/${param0}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    params: { ...queryParams },
    data: body,
    ...(options || {}),
  });
}

/** 取回留存当时的简历快照 GET /api/career/records/${param0}/attachment */
export async function readCareerAttachment(
  // 叠加生成的Param类型 (非body参数swagger默认没有生成对象)
  params: API.readCareerAttachmentParams,
  options?: { [key: string]: any }
) {
  const { record_id: param0, ...queryParams } = params;
  return request<API.ExportSnapshotRequest>(`/api/career/records/${param0}/attachment`, {
    method: "GET",
    params: { ...queryParams },
    ...(options || {}),
  });
}
