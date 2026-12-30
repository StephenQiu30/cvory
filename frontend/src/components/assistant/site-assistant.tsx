"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, BriefcaseBusiness, FilePenLine, LayoutTemplate } from "lucide-react";
import { drafts, library } from "@/components/layout/navigation-config";
import { Button } from "@/components/ui/button";
import { AssistantLauncher } from "./launcher";

export function SiteAssistant() {
  const path = usePathname();
  if (!["/", drafts.href].includes(path) && !/^\/(?:templates|guides)\//.test(path)) return null;
  const writing = path === drafts.href;
  const links = [
    writing ? { label: "新建或导入简历", href: "/#studio-title", icon: FilePenLine } : drafts,
    { ...library, icon: LayoutTemplate },
    { label: "匹配岗位与准备面试", href: "/career", icon: BriefcaseBusiness },
  ];
  return (
    <AssistantLauncher>
      {(minimize) => (
        <div className="grid gap-3">
          <p>打开一份简历，我可以带你找到要改的地方，也能根据选中的经历改写或出面试题。</p>
          <div className="grid gap-1">
            {links.map(({ href, label, icon: Icon }) => (
              <Button key={href} asChild variant="ghost" className="mobile-control justify-start">
                <Link href={href} onClick={minimize}>
                  <Icon aria-hidden />
                  {label}
                  <ArrowUpRight aria-hidden className="ml-auto" />
                </Link>
              </Button>
            ))}
          </div>
        </div>
      )}
    </AssistantLauncher>
  );
}
