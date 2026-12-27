"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ArrowRight, Files, Plus } from "lucide-react";
import { IntroHeading } from "@/components/layout/headings";
import { Button } from "@/components/ui/button";
import {
  getStoredAuthSession,
  subscribeAuthSession,
  getServerAuthSession,
} from "@/lib/auth-session";
import {
  getLocalDraftsSnapshot,
  getLocalDraftsServerSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
import type { SupportedTemplateId } from "@/lib/contract/contract";
import { ResumeImportDialog } from "./resume-import-dialog";
import type { Example } from "@/lib/templates/samples";
import { UseTemplateButton } from "./use-template-button";
import { TemplateSelect } from "./template-select";

export function ResumeStart({
  templateId,
  starter,
  onTemplateChange,
}: {
  templateId: SupportedTemplateId | null;
  starter: Example;
  onTemplateChange: (id: SupportedTemplateId) => void;
}) {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  const recent = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  )[0];

  return (
    <section
      aria-labelledby="studio-title"
      className="flex flex-col items-center gap-6 py-10 text-center sm:py-16"
    >
      <div className="flex flex-col gap-3">
        <IntroHeading id="studio-title">免费在线制作中文简历</IntroHeading>
        <p className="text-muted-foreground text-sm leading-relaxed text-balance sm:text-base">
          导入 Word 或 PDF，边写边预览 A4 排版。
          <br className="sm:hidden" />
          免注册下载 PDF、Word 和图片。
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {session ? (
          <Button asChild size="lg" className="min-h-10 max-[821px]:min-h-11">
            <Link href="/resumes">
              <Files data-icon="inline-start" />
              我的简历
            </Link>
          </Button>
        ) : (
          <UseTemplateButton
            templateId={templateId ?? "classic-single"}
            prominent
            label="新建简历"
            starter={starter}
            icon={Plus}
            className="min-h-10 min-w-28"
          />
        )}
        <ResumeImportDialog defaultTemplate={templateId ?? "classic-single"} />
      </div>
      {templateId && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">已选版式</span>
          <TemplateSelect
            label="新建与导入版式"
            value={templateId}
            onValueChange={onTemplateChange}
            className="w-fit"
          />
        </div>
      )}
      {!session && recent && (
        <div className="max-w-full min-w-0" data-nosnippet>
          <Button asChild variant="link" size="sm" className="max-w-full max-[821px]:min-h-11">
            <Link href={`/resume/${recent.id}`}>
              <span className="truncate">继续编辑「{recent.title}」</span>
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      )}
    </section>
  );
}
