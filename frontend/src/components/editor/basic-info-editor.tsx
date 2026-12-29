import { IconButton } from "@/components/shared/icon-button";
import { ActionMenuContent } from "@/components/shared/action-menu";
import { LabeledInput, FieldSelect, FieldInput } from "@/components/shared/form-controls";
import { SelectItem } from "@/components/ui/select";
import { useRef, useState } from "react";
import { AlignLeft, AlignRight, ChevronDown, EyeOff, ImageUp, Plus, Trash2 } from "lucide-react";
import { PendingButton } from "@/components/shared/pending-button";
import type { PortraitLayout } from "@/lib/templates/presets";
import { ResumePortrait } from "@/components/preview/resume-portrait";
import { Button } from "@/components/ui/button";
import { emailIssue } from "@/lib/storage/authoring";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { ViewGroup, ViewOption } from "@/components/shared/view-switcher";
import {
  getVisibleOptionalFields,
  HEADER_FIELD_LABELS,
  OPTIONAL_BASIC_FIELDS,
  type AvatarAlignment,
  type BasicsSection,
  type CustomFieldItem,
  type OptionalBasicField,
} from "@/lib/contract/contract";
import { generateStableId } from "@/lib/storage/local-drafts";

const grid =
  "grid min-w-0 grid-cols-1 items-end gap-3 @min-[19rem]/basics:grid-cols-2 @min-[32rem]/basics:grid-cols-3";

interface OptionalFieldSpec {
  group: "profile" | "other";
  type?: "url";
  placeholder?: string;
  options?: readonly string[];
  maxLength: number;
}
export const fields: Record<OptionalBasicField, OptionalFieldSpec> = {
  gender: { group: "profile", options: ["男", "女"], maxLength: 20 },
  age: { placeholder: "如 24 岁", group: "profile", maxLength: 20 },
  github: { placeholder: "github.com/username", group: "profile", type: "url", maxLength: 200 },
  wechat: { group: "profile", maxLength: 80 },
  degree: { placeholder: "如 本科", group: "other", maxLength: 40 },
  website: { placeholder: "example.com", group: "other", type: "url", maxLength: 200 },
  location: { group: "other", maxLength: 80 },
  expected_salary: { placeholder: "如 15–20K", group: "other", maxLength: 60 },
  work_years: { placeholder: "如 3 年", group: "other", maxLength: 40 },
};
export const jobStatuses = [
  "在职",
  "在职-考虑机会",
  "在职-暂不考虑",
  "在职-月内到岗",
  "离职",
  "离职-随时到岗",
  "在读",
  "应届毕业生",
  "实习中",
  "自由职业",
];
const additionalFieldNames = ["身高", "体重", "籍贯", "民族", "政治面貌", "婚姻状况"];

function optionalFieldId(key: OptionalBasicField) {
  return key === "location" ? "basics-city" : `basics-${key}`;
}

export function ChoiceField({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <FieldSelect
      value={value || "__empty"}
      onValueChange={(next) => onChange(next === "__empty" ? "" : next)}
      id={id}
      label={label}
    >
      <SelectItem value="__empty">未填写</SelectItem>
      {value && !options.includes(value) && <SelectItem value={value}>{value}</SelectItem>}
      {options.map((option) => (
        <SelectItem key={option} value={option}>
          {option}
        </SelectItem>
      ))}
    </FieldSelect>
  );
}

function HideField({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <IconButton size="icon-xs" label={`隐藏${label}`} onClick={onClick}>
      <EyeOff aria-hidden="true" />
    </IconButton>
  );
}

function CustomField({
  field,
  onRename,
  onEdit,
  onHide,
}: {
  field: CustomFieldItem;
  onRename: (label: string) => void;
  onEdit: (value: string) => void;
  onHide: () => void;
}) {
  return (
    <FieldGroup className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] items-end gap-2 wrap-anywhere">
      <LabeledInput
        id={`basics-custom-name-${field.id}`}
        label="字段名"
        maxLength={40}
        defaultValue={field.label}
        key={field.label}
        onBlur={(event) => {
          const label = event.currentTarget.value.trim();
          event.currentTarget.value = label || field.label;
          if (label && label !== field.label) onRename(label);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") {
            event.currentTarget.value = field.label;
            event.currentTarget.blur();
          }
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      <LabeledInput
        id={`basics-custom-${field.id}`}
        label={field.label}
        value={field.value}
        maxLength={240}
        onChange={(e) => onEdit(e.target.value)}
      />
      <HideField label={field.label} onClick={onHide} />
    </FieldGroup>
  );
}

export function BasicInfoEditor({
  basics,
  portrait,
  onUpdate,
  onUpload,
  onRemoveAvatar,
  uploading,
}: {
  basics: BasicsSection;
  portrait: PortraitLayout;
  onUpdate: (patch: Partial<BasicsSection>) => void;
  onUpload: (file: File) => Promise<void>;
  onRemoveAvatar: () => void;
  uploading: boolean;
}) {
  const avatarInput = useRef<HTMLInputElement>(null);
  const addTrigger = useRef<HTMLButtonElement>(null);
  const focusAfterMenu = useRef<string | null>(null);
  const [activeMessage, setActiveMessage] = useState("");
  const visibleKeys = getVisibleOptionalFields(basics);

  const quickFields = OPTIONAL_BASIC_FIELDS.filter(
    (key) => fields[key].group === "other" && !visibleKeys.includes(key)
  );
  const hiddenCustom = basics.custom_fields.filter((field) => !field.visible);
  function focusAfterHide(label: string) {
    setActiveMessage(`已隐藏${label}，重新添加后会保留原内容。`);
    addTrigger.current?.focus({ preventScroll: true });
  }
  function restoreField(key: OptionalBasicField) {
    onUpdate({ visible_optional_fields: [...visibleKeys, key] });
    setActiveMessage(`已添加${HEADER_FIELD_LABELS[key]}`);
  }
  function updateCustom(id: string, patch: Partial<CustomFieldItem>) {
    onUpdate({
      custom_fields: basics.custom_fields.map((field) =>
        field.id === id ? { ...field, ...patch } : field
      ),
    });
  }
  const availablePresets = additionalFieldNames.filter(
    (label) => !basics.custom_fields.some((f) => f.label === label)
  );
  function addCustom(label: string, editLabel: boolean) {
    const id = generateStableId("cf");
    if (editLabel) {
      requestAnimationFrame(() => {
        const input = document.getElementById(`basics-custom-name-${id}`);
        if (input instanceof HTMLInputElement) {
          input.focus();
          input.select();
        }
      });
    } else focusAfterMenu.current = `basics-custom-${id}`;
    onUpdate({ custom_fields: [...basics.custom_fields, { id, label, value: "", visible: true }] });
  }
  function renderOptional(key: OptionalBasicField) {
    const spec = fields[key];
    const id = optionalFieldId(key);
    const change = (value: string) =>
      onUpdate({ [key]: value, visible_optional_fields: visibleKeys });
    return (
      <Field key={key} className="min-w-0">
        <div className="flex items-center justify-between gap-1">
          <FieldLabel htmlFor={id}>{HEADER_FIELD_LABELS[key]}</FieldLabel>
          <HideField
            label={HEADER_FIELD_LABELS[key]}
            onClick={() => {
              onUpdate({ visible_optional_fields: visibleKeys.filter((item) => item !== key) });
              requestAnimationFrame(() => focusAfterHide(HEADER_FIELD_LABELS[key]));
            }}
          />
        </div>
        {spec.options ? (
          <ChoiceField
            id={id}
            label={HEADER_FIELD_LABELS[key]}
            options={spec.options}
            value={basics[key]}
            onChange={change}
          />
        ) : (
          <FieldInput
            id={id}
            type={spec.type || "text"}
            placeholder={spec.placeholder}
            spellCheck={spec.type === "url" ? false : undefined}
            autoCapitalize={spec.type === "url" ? "none" : undefined}
            value={basics[key]}
            maxLength={spec.maxLength}
            onChange={(e) => change(e.target.value)}
          />
        )}
      </Field>
    );
  }
  function optionalGroup(group: OptionalFieldSpec["group"]) {
    const keys = OPTIONAL_BASIC_FIELDS.filter((key) => fields[key].group === group);
    const shown = keys.filter((key) => visibleKeys.includes(key));
    return (
      <>
        {shown.length > 0 && (
          <FieldGroup className="grid min-w-0 grid-cols-1 items-end gap-3 @min-[19rem]/basics:grid-cols-2">
            {shown.map(renderOptional)}
          </FieldGroup>
        )}
      </>
    );
  }
  return (
    <section id="section-basics" className="@container/basics min-w-0 scroll-mt-4">
      <FieldGroup className="[&_[data-slot=field-label]]:text-muted-foreground gap-5 [&_[data-slot=field-label]]:font-normal md:[&_[data-slot=input]]:h-9 md:[&_[data-slot=select-trigger]]:h-9">
        <FieldGroup className="grid min-w-0 grid-cols-1 gap-3 @min-[19rem]/basics:grid-cols-2 @min-[32rem]/basics:grid-cols-[0.85fr_1fr_1.45fr] [&>:last-child]:col-span-full @min-[32rem]/basics:[&>:last-child]:col-span-1">
          <LabeledInput
            id="basics-name"
            label="姓名"
            autoComplete="name"
            maxLength={80}
            value={basics.full_name}
            onChange={(e) => onUpdate({ full_name: e.target.value })}
          />
          <LabeledInput
            id="basics-phone"
            label={HEADER_FIELD_LABELS.phone}
            type="tel"
            autoComplete="tel"
            maxLength={40}
            value={basics.phone}
            onChange={(e) => onUpdate({ phone: e.target.value })}
          />
          <LabeledInput
            id="basics-email"
            error={emailIssue(basics.email)}
            autoCapitalize="none"
            spellCheck={false}
            label={HEADER_FIELD_LABELS.email}
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            maxLength={120}
            value={basics.email}
            onChange={(e) => onUpdate({ email: e.target.value })}
          />
        </FieldGroup>

        <Field aria-busy={uploading}>
          <span className="text-muted-foreground text-sm">头像</span>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
            <div className="row-span-2">
              <ResumePortrait src={basics.avatar_url} layout={portrait} variant="field" />
            </div>
            <input
              type="file"
              ref={avatarInput}
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onUpload(file);
                e.currentTarget.value = "";
              }}
            />
            <div className="flex flex-wrap items-center gap-1 self-end">
              <PendingButton
                id="basics-avatar-upload"
                aria-describedby={basics.avatar_url ? undefined : "avatar-hint"}
                aria-label={
                  uploading ? "正在处理头像" : basics.avatar_url ? "更换头像" : "上传头像"
                }
                type="button"
                variant="secondary"
                size="sm"
                busy={uploading}
                icon={<ImageUp data-icon="inline-start" aria-hidden />}
                onClick={() => avatarInput.current?.click()}
              >
                {uploading ? "处理中…" : basics.avatar_url ? "更换头像" : "上传头像"}
              </PendingButton>
              {basics.avatar_url && (
                <IconButton
                  compact

                  size="icon-sm"
                  label="移除头像"
                  onClick={() => {
                    onRemoveAvatar();
                    requestAnimationFrame(() =>
                      document.getElementById("basics-avatar-upload")?.focus()
                    );
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </IconButton>
              )}
            </div>
            {!basics.avatar_url && (
              <FieldDescription id="avatar-hint" className="self-start text-xs leading-5">
                JPG、PNG 或 WebP，不超过 5 MB
              </FieldDescription>
            )}
            {basics.avatar_url && (
              <ViewGroup
                type="single"
                size="sm"
                aria-label="头像位置"
                className="col-span-2 max-w-full flex-wrap self-start @min-[23rem]/basics:col-span-1 @min-[23rem]/basics:col-start-2"
                value={basics.avatar_alignment ?? "right"}
                onValueChange={(value: AvatarAlignment | "") => {
                  if (value) onUpdate({ avatar_alignment: value });
                }}
              >
                <ViewOption value="template">跟随模板</ViewOption>
                <ViewOption value="left" aria-label="左对齐" title="左对齐">
                  <AlignLeft aria-hidden="true" className="@min-[19rem]/basics:hidden" />
                  <span className="hidden @min-[19rem]/basics:inline">左对齐</span>
                </ViewOption>
                <ViewOption value="right" aria-label="右对齐" title="右对齐">
                  <AlignRight aria-hidden="true" className="@min-[19rem]/basics:hidden" />
                  <span className="hidden @min-[19rem]/basics:inline">右对齐</span>
                </ViewOption>
                <ViewOption value="hidden" aria-label="隐藏头像" title="隐藏头像">
                  <EyeOff aria-hidden="true" className="@min-[19rem]/basics:hidden" />
                  <span className="hidden @min-[19rem]/basics:inline">隐藏</span>
                </ViewOption>
              </ViewGroup>
            )}
          </div>
        </Field>
        {optionalGroup("profile")}
        <FieldSet className="min-w-0 gap-3">
          <FieldLegend>求职意向</FieldLegend>
          <FieldGroup className={grid}>
            <Field>
              <FieldLabel htmlFor="basics-job-status">{HEADER_FIELD_LABELS.job_status}</FieldLabel>
              <ChoiceField
                id="basics-job-status"
                label={HEADER_FIELD_LABELS.job_status}
                value={basics.job_status}
                options={jobStatuses}
                onChange={(value) => onUpdate({ job_status: value })}
              />
            </Field>
            <LabeledInput
              id="basics-role"
              placeholder="如 产品设计师"
              label={HEADER_FIELD_LABELS.target_role}
              maxLength={80}
              value={basics.target_role}
              onChange={(e) => onUpdate({ target_role: e.target.value })}
            />
            <LabeledInput
              id="basics-expected-city"
              placeholder="如 上海、杭州"
              label={HEADER_FIELD_LABELS.expected_city}
              maxLength={60}
              value={basics.expected_city}
              onChange={(e) => onUpdate({ expected_city: e.target.value })}
            />
          </FieldGroup>
        </FieldSet>
        <FieldSet aria-label="其他信息" className="min-w-0 gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-base font-medium">其他信息</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  ref={addTrigger}
                  className="mobile-control"
                  variant="secondary"
                  size="sm"
                >
                  <Plus data-icon="inline-start" />
                  添加字段
                  <ChevronDown data-icon="inline-end" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <ActionMenuContent
                align="start"
                onCloseAutoFocus={(e) => {
                  const id = focusAfterMenu.current;
                  if (id) {
                    e.preventDefault();
                    focusAfterMenu.current = null;
                    requestAnimationFrame(() => document.getElementById(id)?.focus());
                  }
                }}
              >
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => addCustom("自定义项", true)}>
                    自定义字段
                  </DropdownMenuItem>
                  {OPTIONAL_BASIC_FIELDS.filter((key) => !visibleKeys.includes(key)).map((key) => (
                    <DropdownMenuItem
                      key={key}
                      onSelect={() => {
                        focusAfterMenu.current = optionalFieldId(key);
                        restoreField(key);
                      }}
                    >
                      {HEADER_FIELD_LABELS[key]}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {hiddenCustom.length > 0 && (
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>恢复已隐藏字段</DropdownMenuLabel>
                    {hiddenCustom.map((field) => (
                      <DropdownMenuItem
                        key={field.id}
                        onSelect={() => {
                          focusAfterMenu.current = `basics-custom-${field.id}`;
                          updateCustom(field.id, { visible: true });
                        }}
                      >
                        <span className="max-w-48 truncate" title={field.label}>
                          {field.label}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                )}
                {hiddenCustom.length > 0 && availablePresets.length > 0 && (
                  <DropdownMenuSeparator />
                )}
                {availablePresets.length > 0 && (
                  <DropdownMenuGroup>
                    {availablePresets.map((label) => (
                      <DropdownMenuItem key={label} onSelect={() => addCustom(label, false)}>
                        {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                )}
              </ActionMenuContent>
            </DropdownMenu>
          </div>
          {optionalGroup("other")}
          {basics.custom_fields
            .filter((f) => f.visible)
            .map((field) => (
              <CustomField
                key={field.id}
                field={field}
                onRename={(label) => updateCustom(field.id, { label })}
                onEdit={(value) => updateCustom(field.id, { value })}
                onHide={() => {
                  updateCustom(field.id, { visible: false });
                  requestAnimationFrame(() => focusAfterHide(field.label));
                }}
              />
            ))}
          {quickFields.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {quickFields.map((key) => (
                <Button
                  key={key}
                  variant="outline"
                  size="sm"
                  className="mobile-control text-muted-foreground border-dashed"
                  aria-label={"添加" + HEADER_FIELD_LABELS[key]}
                  onClick={() => {
                    restoreField(key);
                    requestAnimationFrame(() =>
                      document.getElementById(optionalFieldId(key))?.focus()
                    );
                  }}
                >
                  <Plus data-icon="inline-start" />
                  {HEADER_FIELD_LABELS[key]}
                </Button>
              ))}
            </div>
          )}
        </FieldSet>
        <span className="sr-only" role="status">
          {activeMessage}
        </span>
      </FieldGroup>
    </section>
  );
}
