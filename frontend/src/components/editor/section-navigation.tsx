"use client";

import { ArrowRight, Eye, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isRichTextOnlySection } from "@/lib/contract/contract";
import { dateIssue } from "@/lib/storage/authoring";
import type { useAuthoring } from "./use-authoring";

type Editor = ReturnType<typeof useAuthoring>;

export function SectionNavigation({
  editor,
  onPreview,
}: {
  editor: Editor;
  onPreview: () => void;
}) {
  const { section, item, following: next } = editor;
  return (
    <div className="bg-background flex shrink-0 gap-2 px-5 py-3">
      {section && !isRichTextOnlySection(section.type) && (
        <Button
          variant="outline"
          className="min-w-0 max-[820px]:min-h-11"
          aria-label={(item ? "再加一段" : "添加") + section.title}
          onClick={() => editor.begin(section)}
        >
          <Plus data-icon="inline-start" />
          {item ? "再加一段" : "添加经历"}
        </Button>
      )}
      {next ? (
        <Button
          id="section-continue"
          variant="secondary"
          className="min-w-0 flex-1 max-[820px]:min-h-11"
          onClick={editor.advance}
        >
          <span className="truncate">填写{next.title}</span>
          <ArrowRight data-icon="inline-end" />
        </Button>
      ) : (
        <Button
          id="section-continue"
          variant="secondary"
          className="min-w-0 flex-1 max-[820px]:min-h-11"
          onClick={onPreview}
        >
          <Eye data-icon="inline-start" />
          查看预览
        </Button>
      )}
    </div>
  );
}

export function AdditionActions({
  editor,
  compactHeight,
}: {
  editor: Editor;
  compactHeight: boolean;
}) {
  const { pending, selection, select } = editor;
  const pendingDateIssue = pending?.item && dateIssue(pending.item);
  return (
    <div
      className={
        "bg-background flex shrink-0 flex-col gap-2 px-5 " + (compactHeight ? "py-1" : "py-3")
      }
    >
      {(!compactHeight || !editor.canAdd) && (
        <p className="text-muted-foreground text-xs" role="status">
          {editor.stale ? (
            "其他页面更新了简历。载入最新稿会保留本次试填。"
          ) : editor.canAdd ? (
            "确认后保存到这份简历。"
          ) : pendingDateIssue ? (
            <Button
              variant="link"
              size="sm"
              className="h-auto whitespace-normal"
              onClick={() => select({ ...selection, field: pendingDateIssue.field })}
            >
              检查{pendingDateIssue.field === "start_month" ? "开始" : "结束"}月份
              <ArrowRight data-icon="inline-end" />
            </Button>
          ) : (
            "填写名称或正文后即可添加。"
          )}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="outline" className="min-h-11 flex-1" onClick={editor.cancel}>
          取消
        </Button>
        {editor.stale ? (
          <Button className="min-h-11 flex-1" onClick={editor.reviewAddition}>
            载入最新稿
          </Button>
        ) : (
          <Button
            className="min-h-11 flex-1"
            onClick={(event) => {
              editor.add();
              if (event.detail === 0)
                requestAnimationFrame(() =>
                  document.getElementById("section-continue")?.focus({ preventScroll: true })
                );
            }}
            disabled={!editor.canAdd}
          >
            确认添加
          </Button>
        )}
      </div>
    </div>
  );
}
