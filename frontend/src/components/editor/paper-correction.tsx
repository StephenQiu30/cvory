"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { LabeledInput } from "@/components/shared/form-controls";
import { HEADER_FIELD_LABELS, OPTIONAL_BASIC_FIELDS } from "@/lib/contract/contract";
import { dateIssue, emailIssue, entryLabels } from "@/lib/storage/authoring";
import { ChoiceField, fields, jobStatuses } from "./basic-info-editor";
import { MonthPicker } from "./month-picker";
import { TiptapEditor } from "./tiptap-editor";
import type { useAuthoring } from "./use-authoring";
import type { useEditorDocument } from "./use-editor-document";

type Props = {
  editor: ReturnType<typeof useAuthoring>;
  profile: ReturnType<typeof useEditorDocument>["profile"];
};

export function PaperCorrection({ editor, profile }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const {
    section,
    item,
    selection: { field },
    patch,
    editBody,
  } = editor;
  const { basics, onUpdate } = profile;
  if (!field) return null;
  if (!section) {
    if (field === "avatar_url")
      return (
        <div className="flex items-center gap-2">
          <input
            ref={file}
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const photo = e.target.files?.[0];
              if (photo) void profile.onUpload(photo);
              e.target.value = "";
            }}
          />
          <Button
            variant="outline"
            className="mobile-control"
            disabled={profile.uploading}
            onClick={() => file.current?.click()}
          >
            {profile.uploading ? "处理中…" : basics.avatar_url ? "替换头像" : "上传头像"}
          </Button>
          {basics.avatar_url && (
            <Button variant="ghost" className="mobile-control" onClick={profile.onRemoveAvatar}>
              移除头像
            </Button>
          )}
        </div>
      );
    const custom = basics.custom_fields.find((f) => f.visible && field === "custom-" + f.id);
    if (custom)
      return (
        <LabeledInput
          label={custom.label}
          value={custom.value}
          maxLength={240}
          onChange={(e) =>
            onUpdate({
              custom_fields: basics.custom_fields.map((f) =>
                f.id === custom.id ? { ...f, value: e.target.value } : f
              ),
            })
          }
        />
      );
    const optional = OPTIONAL_BASIC_FIELDS.find((k) => k === field);
    if (optional || field === "job_status") {
      const key = optional ?? "job_status";
      const options = optional ? fields[optional].options : jobStatuses;
      const label = HEADER_FIELD_LABELS[key];
      if (options)
        return (
          <ChoiceField
            id="paper-choice"
            label={label}
            options={options}
            value={basics[key]}
            onChange={(v) => onUpdate({ [key]: v })}
          />
        );
      if (optional)
        return (
          <LabeledInput
            label={label}
            value={basics[optional]}
            type={fields[optional].type}
            maxLength={fields[optional].maxLength}
            onChange={(e) => onUpdate({ [optional]: e.target.value })}
          />
        );
    }
    if (
      field === "full_name" ||
      field === "phone" ||
      field === "email" ||
      field === "target_role" ||
      field === "expected_city"
    ) {
      const limits = { full_name: 80, phone: 40, email: 120, target_role: 80, expected_city: 60 };
      return (
        <LabeledInput
          label={field === "full_name" ? "姓名" : HEADER_FIELD_LABELS[field]}
          value={basics[field]}
          maxLength={limits[field]}
          error={field === "email" ? emailIssue(basics.email) : undefined}
          onChange={(e) => onUpdate({ [field]: e.target.value })}
        />
      );
    }
    return null;
  }
  const names = entryLabels(section.type);
  if (field === "body" || !item)
    return (
      <TiptapEditor
        ariaLabel={"纸面修改" + (item ? names[2] : section.title)}
        value={item ? item.content_html : section.rich_text_html}
        onChange={editBody}
      />
    );
  if (field === "start_month" || field === "end_month" || field === "is_current") {
    const start = field === "start_month";
    const name = start ? "start_month" : "end_month";
    const error = dateIssue(item);
    return (
      <div className="flex items-end gap-2">
        <MonthPicker
          id={"paper-" + name}
          name={name}
          value={item[name]}
          disabled={!start && item.is_current}
          other={start ? (item.is_current ? "" : item.end_month) : item.start_month}
          error={error?.field === name ? error.message : undefined}
          onChange={(value) => patch({ [name]: value })}
        />
        {!start && (
          <Button
            variant={item.is_current ? "secondary" : "outline"}
            aria-pressed={item.is_current}
            onClick={() => patch({ is_current: !item.is_current })}
          >
            至今
          </Button>
        )}
      </div>
    );
  }
  const key =
    field === "department" || field === "subtitle" || field === "location" || field === "link"
      ? field
      : "title";
  const labels = {
    department: "部门名称",
    title: names[0],
    subtitle: names[1],
    location: "城市",
    link: "相关链接",
  };
  return (
    <LabeledInput
      label={labels[key]}
      maxLength={key === "location" ? 80 : key === "link" ? 300 : 160}
      value={item[key] ?? ""}
      onChange={(e) => patch({ [key]: e.target.value })}
    />
  );
}
