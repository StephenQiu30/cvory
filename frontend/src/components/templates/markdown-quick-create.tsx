"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileCode2, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { SupportedTemplateId } from "@/lib/contract/contract";
import { createLocalDraft } from "@/lib/storage/local-drafts";
import { parseImportedResume, summarizeResumeContent } from "@/lib/storage/resume-import";
import { RESUME_TEMPLATE_PRESETS, STARTER_RESUME_MARKDOWN } from "@/lib/templates/presets";

export function MarkdownQuickCreate({ disabled = false }: { readonly disabled?: boolean }) {
  const router = useRouter();
  const [opening, startNavigation] = useTransition();
  const [templateId, setTemplateId] = useState<SupportedTemplateId>("classic-single");
  const [title, setTitle] = useState("Markdown 简历");
  const [markdown, setMarkdown] = useState(STARTER_RESUME_MARKDOWN);
  const [submitError, setSubmitError] = useState("");

  const preview = useMemo(() => {
    if (!markdown.trim()) {
      return { content: null, error: "请输入或粘贴 Markdown 简历内容。" };
    }
    try {
      const content = parseImportedResume(markdown, "md");
      return { content, summary: summarizeResumeContent(content), error: "" };
    } catch (cause) {
      return {
        content: null,
        error: cause instanceof Error ? cause.message : "暂无法识别当前 Markdown 结构。",
      };
    }
  }, [markdown]);

  function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!preview.content || opening || disabled) return;
    setSubmitError("");
    try {
      const resolvedTitle =
        title.trim() ||
        (preview.summary?.fullName ? `${preview.summary.fullName}的简历` : "Markdown 简历");
      const draft = createLocalDraft(templateId, resolvedTitle.slice(0, 120), preview.content);
      startNavigation(() => router.push(`/resume/${draft.id}`));
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : "无法创建本机草稿，请重试。");
    }
  }

  return (
    <form onSubmit={handleCreate} className="mt-5 grid max-w-2xl gap-5">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="md-quick-title">简历名称</FieldLabel>
            <Input
              id="md-quick-title"
              maxLength={120}
              value={title}
              disabled={disabled || opening}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="例如，全栈开发工程师"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="md-quick-template">初始纸样模板</FieldLabel>
            <Select
              value={templateId}
              disabled={disabled || opening}
              onValueChange={(value) => setTemplateId(value as SupportedTemplateId)}
            >
              <SelectTrigger id="md-quick-template" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {RESUME_TEMPLATE_PRESETS.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id}>
                      {preset.name}（{preset.badge}）
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <Field data-invalid={Boolean(preview.error || submitError)}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <FieldLabel htmlFor="md-quick-source">Markdown 内容</FieldLabel>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={disabled || opening}
                onClick={() => setMarkdown(STARTER_RESUME_MARKDOWN)}
              >
                <RotateCcw data-icon="inline-start" aria-hidden="true" />
                填入示例
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={disabled || opening || !markdown}
                onClick={() => setMarkdown("")}
              >
                清空
              </Button>
            </div>
          </div>
          <Textarea
            id="md-quick-source"
            value={markdown}
            disabled={disabled || opening}
            aria-invalid={Boolean(preview.error || submitError)}
            aria-describedby={
              preview.error || submitError ? "md-quick-hint md-quick-error" : "md-quick-hint"
            }
            onChange={(event) => setMarkdown(event.target.value)}
            placeholder="# 姓名&#10;手机号 | 邮箱 | 意向岗位&#10;&#10;## 工作经历&#10;### 公司 | 职位 | 2023-03 - 至今&#10;- 用数据量化成果"
            className="min-h-72 font-mono text-sm"
          />
          <FieldDescription id="md-quick-hint">
            使用 <code className="text-xs"># 姓名</code>、<code className="text-xs">## 模块</code>、
            <code className="text-xs">### 标题 | 角色 | 起止时间</code>{" "}
            组织结构，创建后仍可随时切回表单可视化编辑。
          </FieldDescription>
          {(preview.error || submitError) && (
            <FieldError id="md-quick-error">{submitError || preview.error}</FieldError>
          )}
        </Field>

        {preview.summary && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">已识别结构：</span>
            {preview.summary.fullName && (
              <Badge variant="outline">{preview.summary.fullName}</Badge>
            )}
            <Badge variant="secondary">{preview.summary.sectionCount} 个模块</Badge>
            <Badge variant="secondary">{preview.summary.itemCount} 条经历</Badge>
            {preview.summary.sectionTitles.map((sectionTitle) => (
              <Badge key={sectionTitle} variant="outline">
                {sectionTitle}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <Button type="submit" disabled={disabled || opening || !preview.content}>
            <FileCode2 data-icon="inline-start" aria-hidden="true" />
            {opening ? "正在创建…" : "生成简历并编辑"}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
