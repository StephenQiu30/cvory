import { Ban, LogOut, ShieldCheck, ShieldOff, UserCheck } from "lucide-react";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

export const userActions = {
  link: { label: "关联账号", icon: UserCheck },
  promote: { label: "设为管理员", icon: ShieldCheck },
  demote: { label: "设为普通用户", icon: ShieldOff },
  enable: { label: "启用账号", icon: UserCheck },
  disable: { label: "停用账号", icon: Ban },
  revoke: { label: "强制下线", icon: LogOut },
};
export const settingLabels: Record<API.PlatformSetting["key"], string> = {
  registration: "新用户注册",
  sharing: "公开分享",
  exports: "成品导出",
};
export const categories: Record<API.PlatformLog["category"], string> = {
  management: "管理操作",
  auth: "登录与权限",
  business: "业务操作",
  system: "接口异常",
};
const logLabels = new Map<string, string>([
  ...Object.entries(userActions).map(([key, { label }]) => [key, label] as const),
  ["register", "注册账号"],
  ["login", "登录"],
  ["logout", "退出登录"],
  ["refresh", "刷新会话"],
  ["access_denied", "访问被拒"],
  ["create_resume", "新建简历"],
  ["claim_resume", "认领简历"],
  ["duplicate_resume", "复制简历"],
  ["delete_resume", "删除简历"],
  ["share", "变更分享"],
  ["backup", "下载备份"],
  ["avatar", "上传头像"],
  ["import", "导入简历"],
  ["export", "导出简历"],
  ["request_failed", "请求失败"],
  ["revoke_share", "撤销分享"],
  ["feature_on", "开启功能"],
  ["feature_off", "暂停功能"],
]);
const targets = new Map<string, string>([
  ...Object.entries(settingLabels),
  ["github", "GitHub"],
  ["google", "Google"],
  ["password", "邮箱密码"],
  ["pdf", "PDF"],
  ["docx", "Word"],
  ["png", "PNG"],
]);
export function describeLog(entry: API.PlatformLog) {
  return {
    label: logLabels.get(entry.action) ?? entry.action,
    actor: entry.actor === "guest" ? "访客" : entry.actor,
    target: targets.get(entry.target) ?? entry.target,
  };
}
const templates = new Map<string, string>(
  RESUME_TEMPLATE_PRESETS.map((item) => [item.id, item.name])
);
export function templateName(id: string) {
  return templates.get(id) ?? id;
}
