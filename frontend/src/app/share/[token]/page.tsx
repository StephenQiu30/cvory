"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { isAxiosError } from "axios";
import { Badge } from "@/components/ui/badge";
import { ThemeMenu } from "@/components/layout/theme-menu";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import { BrandLink, SkipToContent } from "@/components/layout/basic-layout";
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
import { resumeJsonBackupSchema, type ResumeJsonBackup } from "@/lib/contract/contract";

interface SharePageProps {
  readonly params: Promise<{ readonly token: string }>;
}

export default function SharePage({ params }: SharePageProps) {
  const { token } = use(params);
  return <SharedResume key={token} token={token} />;
}

function SharedResume({ token }: { token: string }) {
  const [result, setResult] = useState<ResumeJsonBackup | "loading" | "missing" | "unavailable">(
    "loading"
  );
  const [attempt, setAttempt] = useState(0);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const resume = typeof result === "object" ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    getSharedResumeApiShareShareTokenGet({ share_token: token }, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult(resumeJsonBackupSchema.parse(data));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult(
            isAxiosError(error) && [404, 410].includes(error.response?.status ?? 0)
              ? "missing"
              : "unavailable"
          );
        }
      });
    return () => controller.abort();
  }, [attempt, token]);

  return (
    <div className="bg-muted/50 flex min-h-dvh flex-col">
      <SkipToContent />
      <header className="bg-background sticky top-0 z-20 border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-1">
            <BrandLink />
            <Badge variant="secondary">只读</Badge>
          </div>
          <div className="flex items-center gap-2">
            <ThemeMenu />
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
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center gap-4 px-4 py-6 md:px-6 md:py-10"
      >
        <h1 className="sr-only">{resume?.title || "只读简历"}</h1>
        {downloadError && (
          <Alert variant="destructive">
            <AlertDescription>{downloadError}</AlertDescription>
          </Alert>
        )}
        {result === "loading" ? (
          <div role="status" className="w-full max-w-[min(100%,44rem)]">
            <span className="sr-only">正在加载只读简历</span>
            <Skeleton className="aspect-[210/297] w-full" />
          </div>
        ) : !resume ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>
                {result === "missing" ? "无法访问该分享链接" : "暂时无法加载简历"}
              </EmptyTitle>
              <EmptyDescription>
                {result === "missing" ? "该简历分享链接已关闭或不存在。" : "请检查网络连接后重试。"}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {result === "missing" ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href="/#templates">浏览免费简历模板</Link>
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setResult("loading");
                    setAttempt((n) => n + 1);
                  }}
                >
                  重新加载
                </Button>
              )}
            </EmptyContent>
          </Empty>
        ) : (
          <div className="w-full max-w-[min(100%,44rem)] shadow-sm">
            <PaperPreview templateId={resume.template_id} content={resume.content} />
          </div>
        )}
      </main>

      <footer className="bg-background text-muted-foreground border-t py-4 text-center text-xs">
        由简序提供只读展示
      </footer>
    </div>
  );
}
