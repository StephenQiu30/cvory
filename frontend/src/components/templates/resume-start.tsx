"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState, useSyncExternalStore } from "react";
import { ArrowRight, History } from "lucide-react";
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
import type { Example } from "@/lib/templates/samples";
import { readPastedResume } from "@/lib/storage/read-import";
import { ResumeComposer } from "./resume-composer";
import { StartPreview } from "./start-preview";

function ResumeShortcut() {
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

  if (!recent && !session) return null;
  return (
    <div className="min-w-0" data-nosnippet>
      <Button asChild variant="link" size="sm" className="max-w-full max-[821px]:min-h-11">
        <Link href={session ? "/resumes" : "/resume/" + recent.id}>
          <History data-icon="inline-start" />
          <span className="truncate">
            {session ? "继续编辑我的简历" : "继续编辑「" + recent.title + "」"}
          </span>
          <ArrowRight data-icon="inline-end" />
        </Link>
      </Button>
    </div>
  );
}

export function ResumeStart({
  templateId,
  starter,
  onTemplateChange,
  onWritingChange,
}: {
  templateId: SupportedTemplateId;
  starter: Example;
  onTemplateChange: (id: SupportedTemplateId) => void;
  onWritingChange: (editing: boolean) => void;
}) {
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const preview = useMemo(() => {
    if (!deferred.trim()) return undefined;
    try {
      return readPastedResume(deferred);
    } catch {
      // An incomplete heading has no visible content. Never mix the example into user text.
      return null;
    }
  }, [deferred]);
  return (
    <section
      aria-labelledby="studio-title"
      className="grid scroll-mt-16 items-center gap-9 pt-10 pb-16 min-[821px]:grid-cols-2 min-[821px]:gap-8 min-[821px]:py-14 sm:pt-14 lg:gap-16 lg:py-20"
    >
      <div className="mx-auto flex w-full max-w-xl min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-4">
          <IntroHeading id="studio-title" tabIndex={-1}>
            把经历写成好简历
          </IntroHeading>
          <p className="text-muted-foreground max-w-md text-base leading-relaxed text-pretty sm:text-lg">
            自动识别教育、工作和项目经历，实时预览排版。
            <br className="hidden lg:block" />
            免注册，免费导出 PDF、Word 或图片。
          </p>
        </div>
        <ResumeComposer
          starter={starter}
          templateId={templateId}
          text={text}
          preview={preview}
          onTextChange={(value) => {
            setText(value);
            onWritingChange(Boolean(value.trim()));
          }}
        />
        {!text.trim() && <ResumeShortcut />}
      </div>
      <StartPreview
        source={text.trim() ? (preview ?? null) : undefined}
        templateId={templateId}
        starter={starter}
        onTemplateChange={onTemplateChange}
      />
    </section>
  );
}
