// @ts-ignore
/* eslint-disable */
import { httpRequest as request } from "@/lib/api/http"

/** 上传简历头像（Pillow 校验压缩为 WebP 并存入 S3 兼容存储） Processes and uploads an avatar image to S3-compatible object storage. POST /api/uploads/avatar */
export async function uploadAvatarApiUploadsAvatarPost(body: API.BodyUploadAvatarApiUploadsAvatarPost,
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
  
  return request<API.AvatarUploadResponse>('/api/uploads/avatar', {
  method: 'POST',
    data: formData,
    requestType: 'form',
    ...(options || {}),
  });
}

