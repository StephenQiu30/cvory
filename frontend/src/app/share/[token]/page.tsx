"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { Download, FileText } from "lucide-react";
import { ResumePaper } from "@/components/preview/resume-paper";
import { Button } from "@/components/ui/button";
import { exportSnapshotPdfApiExportPdfPost } from "@/services/api/openApiExport";
import { getSharedResumeApiShareShareTokenGet } from "@/services/api/share";
import type { ResumeContent, SupportedTemplateId } from "@/lib/contract/contract";

interface SharePageProps {
  readonly params: Promise<{ readonly token: string }>;
}

export default function SharePage({ params }: SharePageProps) {
  const { token } = use(params);
  const [resume, setResume] = useState<API.PublicSharedResumeResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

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

  async function handleDownloadPdf() {
    if (!resume || isExporting) {
      return;
    }
    setIsExporting(true);
    try {
      const blob = (await exportSnapshotPdfApiExportPdfPost(
        {
          title: resume.title,
          template_id: resume.template_id,
          contract_version: resume.contract_version,
          content: resume.content,
        },
        { responseType: "blob" }
      )) as Blob;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${resume.title || "cvory-resume"}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="bg-canvas flex min-h-screen flex-col">
      <header className="bg-background/95 border-border sticky top-0 z-20 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1152px] items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="text-foreground flex items-center gap-2 text-sm font-semibold tracking-tight"
          >
            <FileText className="size-4" />
            <span>简序 CVory</span>
          </Link>
          {resume ? (
            <Button size="sm" onClick={handleDownloadPdf} disabled={isExporting}>
              <Download className="mr-1.5 size-4" />
              {isExporting ? "导出中..." : "下载 PDF"}
            </Button>
          ) : null}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1152px] flex-1 flex-col items-center px-4 py-8 sm:px-6">
        {isLoading ? (
          <div className="text-muted-foreground py-20 text-sm">正在加载只读简历...</div>
        ) : errorMessage || !resume ? (
          <div className="bg-background border-border flex max-w-md flex-col items-center gap-4 rounded-lg border p-8 text-center">
            <p className="text-foreground text-base font-medium">无法访问该分享链接</p>
            <p className="text-muted-foreground text-sm">
              {errorMessage ?? "分享链接已失效，请联系简历所有者重新开启分享。"}
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href="/">浏览免费简历模板</Link>
            </Button>
          </div>
        ) : (
          <div className="w-full max-w-[794px]">
            <ResumePaper
              templateId={resume.template_id as SupportedTemplateId}
              content={resume.content as unknown as ResumeContent}
            />
          </div>
        )}
      </main>

      <footer className="border-border text-muted-foreground border-t py-6 text-center text-xs">
        由简序 CVory 提供只读在线简历展示
      </footer>
    </div>
  );
}
