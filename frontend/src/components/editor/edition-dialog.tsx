"use client";

import { useState } from "react";
import { History, Trash2, BookmarkPlus } from "lucide-react";
import { PaperViewer } from "@/components/preview/paper-viewer";
import { DialogPanel, ConfirmDialog } from "@/components/shared/dialogs";
import { EmptyState, ErrorAlert } from "@/components/shared/feedback";
import { FieldInput } from "@/components/shared/form-controls";
import { Timestamp } from "@/components/shared/timestamp";
import { Button } from "@/components/ui/button";
import { Dialog, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  Item,
  ItemGroup,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@/components/ui/item";
import {
  MAX_NAMED_EDITIONS,
  type LocalEdition,
  type LocalResumeDocument,
} from "@/lib/contract/contract";
import { sameEdition, sameRevision } from "@/lib/storage/authoring";
import { updateEditions } from "@/lib/storage/local-editions";
import { getTemplatePreset } from "@/lib/templates/presets";

export function EditionDialog({
  doc,
  onClose,
  onRestore,
}: {
  doc: LocalResumeDocument;
  onClose: () => void;
  onRestore: (snapshot: LocalEdition) => boolean;
}) {
  const [base] = useState(doc);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "restore" | "delete"; item: LocalEdition } | null>(
    null
  );
  const named = doc.named_editions ?? [];
  const list = doc.previous_edition ? [doc.previous_edition, ...named] : named;
  const stale = !sameRevision(doc, base);
  const full = named.length >= MAX_NAMED_EDITIONS;
  function apply() {
    if (!confirm) return;
    setConfirm(null);
    if (stale || !list.some((item) => item.id === confirm.item.id)) {
      setError("版本已变化，请重新核对。");
      return;
    }
    if (confirm.kind === "delete") setError(updateEditions(base, { remove: confirm.item.id }));
    else if (onRestore(confirm.item)) onClose();
    else setError("未恢复，请检查稿件是否已更新或本机空间是否足够。");
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPanel size="large">
        <DialogHeader>
          <DialogTitle>本机版本</DialogTitle>
          <DialogDescription>
            版本仅保留在此浏览器，随稿件或账号缓存清除。导入替换和恢复前会自动保留最近一份原稿。
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (stale || full || !name.trim()) return;
            const issue = updateEditions(base, { name });
            setError(issue);
            if (!issue) setName("");
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="edition-name">
                命名版本 · {named.length} / {MAX_NAMED_EDITIONS}
              </FieldLabel>
              <div className="flex gap-2">
                <FieldInput
                  id="edition-name"
                  value={name}
                  placeholder={full ? "请先删除一个命名版本" : "例如，产品经理投递版"}
                  disabled={stale || full}
                  maxLength={40}
                  onChange={(event) => setName(event.target.value)}
                />
                <Button
                  type="submit"
                  className="mobile-control"
                  disabled={stale || full || !name.trim()}
                >
                  <BookmarkPlus data-icon="inline-start" />
                  保存版本
                </Button>
              </div>
            </Field>
          </FieldGroup>
        </form>
        {(stale || error) && (
          <ErrorAlert
            title="无法更新版本"
            description={stale ? "当前稿已更新，请重新打开本机版本。" : error}
          />
        )}
        {!list.length ? (
          <EmptyState
            icon={History}
            title="暂无版本"
            description="在调整版式或针对新岗位改写前，先保存一份当前稿。"
          />
        ) : (
          <ItemGroup aria-label="已保存的版本">
            {list.map((item) => (
              <Item role="listitem" key={item.id} variant="outline" size="sm">
                <ItemContent className="min-w-0 basis-44">
                  <ItemTitle className="max-w-full">
                    <span className="truncate" title={item.name}>
                      {item === doc.previous_edition && "自动 · "}
                      {item.name}
                    </span>
                  </ItemTitle>
                  <ItemDescription>
                    <span className="block truncate">
                      {getTemplatePreset(item.template_id).name} · {item.title}
                    </span>
                    <Timestamp value={item.saved_at} showSeconds />
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <PaperViewer
                    title={item.name}
                    templateId={item.template_id}
                    content={item.content}
                  >
                    <Button variant="ghost" size="sm" className="mobile-control">
                      预览
                    </Button>
                  </PaperViewer>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mobile-control"
                    disabled={stale || sameEdition(item, doc)}
                    onClick={() => setConfirm({ kind: "restore", item })}
                  >
                    {sameEdition(item, doc) ? "与当前相同" : "恢复"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="mobile-control"
                    aria-label={"删除版本 " + item.name}
                    disabled={stale}
                    onClick={() => setConfirm({ kind: "delete", item })}
                  >
                    <Trash2 />
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}
        {confirm && (
          <ConfirmDialog
            title={confirm.kind === "delete" ? "删除这个版本？" : "恢复这个版本？"}
            description={
              confirm.kind === "delete"
                ? "删除「" + confirm.item.name + "」后无法找回，当前稿保持不变。"
                : "将用「" +
                  confirm.item.name +
                  "」恢复稿名、正文和排版。当前稿将替换上一次自动版本。" +
                  (doc.remote_id ? "恢复后将同步到云端。" : "")
            }
            destructive={confirm.kind === "delete"}
            confirmLabel={confirm.kind === "delete" ? "确认删除" : "确认恢复"}
            onDismiss={() => setConfirm(null)}
            onConfirm={apply}
          />
        )}
      </DialogPanel>
    </Dialog>
  );
}
