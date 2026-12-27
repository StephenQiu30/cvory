"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState, useSyncExternalStore } from "react";
import { ArrowRight, ArrowUpRight, History } from "lucide-react";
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
import { UseTemplateButton } from "./use-template-button";
import { PaperPreview } from "@/components/preview/paper-preview";
import { TemplateSelect } from "./template-select";
import styles from "./landing.module.css";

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
  children,
  templateId,
  starter,
  onTemplateChange,
  onWritingChange,
}: {
  children: React.ReactNode;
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
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="studio-title" className={styles.hero}>
      <IntroHeading id="studio-title" tabIndex={-1} className={styles.title}>
        从经历到简历，<span>实时排版。</span>
      </IntroHeading>
      <div className={styles.actions}>
        <UseTemplateButton
          templateId={templateId}
          prominent
          label="新建简历"
          starter={starter}
          icon={ArrowUpRight}
          className="flex-row-reverse"
        />
        <Button
          variant="outline"
          size="lg"
          aria-expanded={open}
          aria-controls="import-form"
          onClick={() => {
            setOpen(!open);
            onWritingChange(!open && Boolean(text.trim()));
          }}
        >
          {open ? "收起导入" : "导入简历"}
        </Button>
        <ResumeShortcut />
      </div>
      <div id="import-form" className={open ? styles.importer : undefined}>
        <div>
          <ResumeComposer
            expanded={open}
            onExpand={() => {
              setOpen(true);
              onWritingChange(Boolean(text.trim()));
            }}
            templateId={templateId}
            text={text}
            preview={preview}
            onTextChange={(value) => {
              setText(value);
              onWritingChange(Boolean(value.trim()));
            }}
          />
          {open && (
            <TemplateSelect
              value={templateId}
              onValueChange={onTemplateChange}
              label="新建与导入版式"
              showPosition
              className="mt-3"
            />
          )}
        </div>
        {open && preview && (
          <div className="max-h-80 overflow-auto rounded-md border" data-nosnippet>
            <PaperPreview
              templateId={templateId}
              content={preview.review.content}
              linkProfiles={false}
            />
          </div>
        )}
      </div>
      {children}
    </section>
  );
}
