import { Ban, CheckCircle2, CircleAlert, CircleDashed, EyeOff, Link2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const states = {
  active: { icon: CheckCircle2, label: "正常", variant: "secondary" },
  disabled: { icon: Ban, label: "停用", variant: "destructive" },
  success: { icon: CheckCircle2, label: "成功", variant: "secondary" },
  failed: { icon: CircleAlert, label: "失败", variant: "destructive" },
  shared: { icon: Link2, label: "公开", variant: "secondary" },
  private: { icon: EyeOff, label: "私有", variant: "outline" },
  deleted: { icon: Trash2, label: "已删除", variant: "outline" },
  up: { icon: CheckCircle2, label: "正常", variant: "secondary" },
  down: { icon: CircleAlert, label: "异常", variant: "destructive" },
  configured: { icon: CheckCircle2, label: "已配置", variant: "secondary" },
  missing: { icon: CircleDashed, label: "未配置", variant: "outline" },
} as const;

export function StatusBadge({ state }: { state: keyof typeof states }) {
  const { icon: Icon, variant, label } = states[state];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden data-icon="inline-start" />
      {label}
    </Badge>
  );
}
