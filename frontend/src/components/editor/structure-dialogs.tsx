"use client";

import { Text } from "@/components/ui/typeset";
import { Eye } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/dialogs";
import { NameDialog } from "@/components/shared/name-dialog";
import { Button } from "@/components/ui/button";
import { getSelectableSections, SectionIcon } from "./section-list";
import { generateStableId } from "@/lib/storage/local-drafts";
import { stripHtmlToText, type ResumeSection } from "@/lib/contract/contract";

export type Prompt =
  | { kind: "add" }
  | { kind: "name"; section?: ResumeSection; value: string }
  | {
      kind: "confirm";
      title: string;
      description: string;
      action: string;
      proceed: () => void;
      destructive?: boolean;
    };

interface Props {
  prompt: Prompt;
  sections: readonly ResumeSection[];
  onCancel: () => void;
  add: (section: ResumeSection) => void;
  restore: (section: ResumeSection) => void;
  rename: (name: string, section?: ResumeSection) => void;
  restoreFocus: (event: Event) => void;
}

export function StructureDialogs({
  prompt,
  sections,
  onCancel,
  add,
  restore,
  rename,
  restoreFocus,
}: Props) {
  if (prompt.kind === "confirm")
    return (
      <ConfirmDialog
        title={prompt.title}
        description={prompt.description}
        confirmLabel={prompt.action}
        destructive={prompt.destructive}
        onCloseAutoFocus={restoreFocus}
        onDismiss={onCancel}
        onConfirm={() => {
          // A confirmed operation may open another prompt.
          onCancel();
          prompt.proceed();
        }}
      />
    );
  const options = getSelectableSections(sections).filter((s) => !s.visible);
  function submit(value: string) {
    if (prompt.kind === "name") rename(value, prompt.section);
    else
      add({
        id: generateStableId("sec"),
        type: "custom",
        title: value,
        visible: true,
        items: [],
        rich_text_html: "",
      });
  }
  return (
    <NameDialog
      kind={prompt.kind === "add" ? "new-section" : prompt.section ? "section" : "resume"}
      initialValue={prompt.kind === "name" ? prompt.value : ""}
      onSave={submit}
      onDismiss={onCancel}
      onCloseAutoFocus={restoreFocus}
    >
      {prompt.kind === "add" && options.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {options.map((s) => {
            const exists = s.items.length > 0 || !!stripHtmlToText(s.rich_text_html);
            return (
              <Button
                key={s.id}
                type="button"
                variant="outline"
                className="min-h-10 min-w-0 justify-start"
                title={s.title}
                onClick={() => (exists ? restore(s) : add(s))}
              >
                {exists ? (
                  <Eye data-icon="inline-start" />
                ) : (
                  <SectionIcon type={s.type} dataIcon="inline-start" />
                )}
                <Text as="span" className="truncate">
                  {exists ? "恢复" : ""}
                  {s.title}
                </Text>
              </Button>
            );
          })}
        </div>
      )}
    </NameDialog>
  );
}
