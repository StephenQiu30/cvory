"use client";

import { ChatPanel, ChatPanelGreeting } from "@/components/assistant-ui/elements/chat-panel";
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
        <ChatPanel>
          <ChatPanelGreeting title="今天想做什么？">
            {links.map(({ href, label, icon: Icon }) => (
              <Button
                key={href}
                asChild
                variant="ghost"
                className="h-12 justify-start gap-3 rounded-xl"
              >
                <Link href={href} onClick={minimize}>
                  <Icon aria-hidden data-icon="inline-start" />
                  {label}
                  <ArrowUpRight aria-hidden data-icon="inline-end" className="ml-auto" />
                </Link>
              </Button>
            ))}
          </ChatPanelGreeting>
        </ChatPanel>
      )}
    </AssistantLauncher>
  );
}
