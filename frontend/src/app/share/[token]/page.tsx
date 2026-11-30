"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import { BrandLink } from "@/components/layout/basic-layout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PaperPreview } from "@/components/preview/paper-preview";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { getSharedResumeApiShareShareTokenGet } from "@/api/share";
import type { ResumeContent, SupportedTemplateId } from "@/lib/contract/contract";

interface SharePageProps {
  readonly params: Promise<{ readonly token: string }>;
}

export default function SharePage({ params }: SharePageProps) {
  const { token } = use(params);
  return <SharedResume key={token} token={token} />;
}

function SharedResume({ token }: { token: string }) {
  const [resume, setResume] = useState<API.PublicSharedResumeResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    getSharedResumeApiShareShareTokenGet({ share_token: token })
      .then((data) => {
        if (!cancelled) {
          setResume(data);
          setErrorMessage(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResume(null);
          setErrorMessage("该简历分享链接已关闭或不存在。");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <header className="bg-background sticky top-0 z-20">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <BrandLink />
          {resume ? (
            <ResumeExportButton
              size="sm"
              snapshot={{
                title: resume.title,
                template_id: resume.template_id,
                contract_version: resume.contract_version,
                content: resume.content,
              }}
              onError={setDownloadError}
            />
          ) : null}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1152px] flex-1 flex-col items-center px-5 py-7 md:py-12">
        {downloadError && (
          <Alert variant="destructive">
            <AlertDescription>{downloadError}</AlertDescription>
          </Alert>
        )}
        {isLoading ? (
          <div role="status" className="w-full max-w-3xl">
            <span className="sr-only">正在加载只读简历</span>
            <Skeleton className="aspect-[210/297] w-full" />
          </div>
        ) : errorMessage || !resume ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>无法访问该分享链接</EmptyTitle>
              <EmptyDescription>
                {errorMessage ?? "分享链接已失效，请联系简历所有者重新开启分享。"}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild variant="secondary" size="sm">
                <Link href="/">浏览免费简历模板</Link>
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="w-full max-w-[526px]">
            <PaperPreview
              templateId={resume.template_id as SupportedTemplateId}
              content={resume.content as unknown as ResumeContent}
            />
          </div>
        )}
      </main>

      <footer className="text-muted-foreground py-6 text-center text-xs">由简序提供只读展示</footer>
    </div>
  );
}
