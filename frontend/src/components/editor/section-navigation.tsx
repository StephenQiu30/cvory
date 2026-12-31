"use client";

import { Text } from "@/components/ui/typeset";
import { withDraftWrite } from "@/lib/storage/draft-cache";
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
    <div className="flex shrink-0 justify-between gap-2 px-4 py-3 min-[821px]:mt-2">
      {section && !isRichTextOnlySection(section.type) && (
        <Button
          variant="secondary"
          className="mobile-control min-w-0"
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
          variant="ghost"
          className="mobile-control min-w-0 max-[821px]:flex-1 min-[821px]:ml-auto"
          onClick={editor.advance}
        >
          <Text as="span" className="truncate">
            填写{next.title}
          </Text>
          <ArrowRight data-icon="inline-end" />
        </Button>
      ) : (
        <Button
          id="section-continue"
          variant="ghost"
          className="mobile-control min-w-0 max-[821px]:flex-1 min-[821px]:ml-auto"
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
    <div className={"flex shrink-0 flex-col gap-2 px-4 " + (compactHeight ? "py-1" : "py-3")}>
      {(editor.stale || !editor.canAdd) && (
        <Text muted size="xs" role="status">
          {editor.stale ? (
            "其他页面更新了简历。载入最新稿会保留本次试填。"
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
            "请填写名称或正文"
          )}
        </Text>
      )}
      <div className="flex gap-2">
        <Button variant="outline" className="mobile-control flex-1" onClick={editor.cancel}>
          取消
        </Button>
        {editor.stale ? (
          <Button className="mobile-control flex-1" onClick={editor.reviewAddition}>
            载入最新稿
          </Button>
        ) : (
          <Button
            className="mobile-control flex-1"
            onClick={async (event) => {
              await withDraftWrite(() => editor.add());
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
