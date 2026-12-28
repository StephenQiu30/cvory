import { BriefcaseBusiness, Files, GraduationCap, ShieldCheck, UserRound } from "lucide-react";

export const drafts = { label: "我的简历", href: "/resumes", icon: Files };
export const accountLinks = [
  { label: "我的账号", href: "/account", icon: UserRound },
  drafts,
  { label: "平台管理", href: "/admin", icon: ShieldCheck },
];
export const examples = [
  { label: "职场人士", href: "/?example=career#templates", icon: BriefcaseBusiness },
  { label: "应届毕业生", href: "/?example=graduate#templates", icon: GraduationCap },
];
export const library = { label: "全部模板", href: "/?templates=all#templates" };
