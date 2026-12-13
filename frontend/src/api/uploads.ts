// @ts-ignore
/* eslint-disable */
import { request } from "@/lib/request";

/** 上传简历头像（WebP / MinIO） Processes and uploads an avatar image to S3-compatible object storage. POST /api/uploads/avatar */
export async function uploadAvatarApiUploadsAvatarPost(
  body: API.AvatarUploadRequest,
  options?: { [key: string]: any }
) {
  const formData = new FormData();

  Object.keys(body).forEach((ele) => {
    const item = (body as any)[ele];

    if (item !== undefined && item !== null) {
      if (typeof item === "object" && !(item instanceof File)) {
        if (item instanceof Array) {
          item.forEach((f) => formData.append(ele, f || ""));
        } else {
          formData.append(ele, new Blob([JSON.stringify(item)], { type: "application/json" }));
        }
      } else {
        formData.append(ele, item);
      }
    }
  });

  return request<API.AvatarUploadResponse>("/api/uploads/avatar", {
    method: "POST",
    data: formData,
    requestType: "form",
    ...(options || {}),
  });
}
