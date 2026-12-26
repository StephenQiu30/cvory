"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { isAxiosError } from "axios";
import { isSharingPaused } from "@/lib/request";
import { PaperFrame } from "@/components/preview/paper-frame";
import { EmptyState, ErrorAlert, LoadingState } from "@/components/shared/feedback";
import { ResumeExportButton } from "@/components/export/resume-export-button";
import { BasicLayout } from "@/components/layout/basic-layout";
import { PaperPreview } from "@/components/preview/paper-preview";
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
  const [result, setResult] = useState<
    ResumeJsonBackup | "loading" | "missing" | "paused" | "unavailable"
  >("loading");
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
            isSharingPaused(error)
              ? "paused"
              : isAxiosError(error) && [404, 410].includes(error.response?.status ?? 0)
                ? "missing"
                : "unavailable"
          );
        }
      });
    return () => controller.abort();
  }, [attempt, token]);

  return (
    <BasicLayout
      mode="share"
      toolbar={
        resume ? (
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
        ) : null
      }
    >
      <h1 className="sr-only">{resume?.title || "只读简历"}</h1>
      {downloadError && <ErrorAlert>{downloadError}</ErrorAlert>}
      {result === "loading" ? (
        <LoadingState
          label="正在加载只读简历"
          className="aspect-[210/297] h-auto max-w-[min(100%,44rem)]"
        />
      ) : !resume ? (
        <EmptyState
          title={
            result === "paused"
              ? "公开分享已暂停"
              : result === "missing"
                ? "无法访问该分享链接"
                : "暂时无法加载简历"
          }
          description={
            result === "paused"
              ? "请稍后重试。"
              : result === "missing"
                ? "该简历分享链接已关闭或不存在。"
                : "请检查网络连接后重试。"
          }
          onRetry={
            result === "missing"
              ? undefined
              : () => {
                  setResult("loading");
                  setAttempt((n) => n + 1);
                }
          }
        >
          {result === "missing" && (
            <Button asChild variant="secondary" size="sm">
              <Link href="/#templates">浏览免费简历模板</Link>
            </Button>
          )}
        </EmptyState>
      ) : (
        <PaperFrame className="w-full max-w-[min(100%,44rem)]">
          <PaperPreview templateId={resume.template_id} content={resume.content} />
        </PaperFrame>
      )}
    </BasicLayout>
  );
}
