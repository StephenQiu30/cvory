import { useRef, useState } from "react";
import {
  AlignLeft,
  AlignRight,
  ChevronDown,
  EyeOff,
  ImageUp,
  Plus,
  Trash2,
  UserRound,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import type { PortraitLayout } from "@/lib/templates/presets";
import { ResumePortrait } from "@/components/preview/resume-portrait";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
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
import { LabeledInput } from "./labeled-input";
import { SectionDisclosure } from "./section-disclosure";

const grid = "grid min-w-0 grid-cols-1 items-end gap-3 @min-[24rem]/basics:grid-cols-3";

interface OptionalFieldSpec {
  group: "profile" | "other";
  type?: "url";
  placeholder?: string;
  options?: readonly string[];
  maxLength: number;
}
const fields: Record<OptionalBasicField, OptionalFieldSpec> = {
  gender: { group: "profile", options: ["男", "女"], maxLength: 20 },
  age: { placeholder: "例如 24 岁", group: "profile", maxLength: 20 },
  github: { placeholder: "github.com/username", group: "profile", type: "url", maxLength: 200 },
  wechat: { group: "profile", maxLength: 80 },
  degree: { placeholder: "例如 本科", group: "other", maxLength: 40 },
  website: { placeholder: "example.com", group: "other", type: "url", maxLength: 200 },
  location: { group: "other", maxLength: 80 },
  expected_salary: { placeholder: "例如 15–20K", group: "other", maxLength: 60 },
  work_years: { placeholder: "例如 3 年", group: "other", maxLength: 40 },
};
const jobStatuses = [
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

function ChoiceField({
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
    <Select
      value={value || "__empty"}
      onValueChange={(next) => onChange(next === "__empty" ? "" : next)}
    >
      <SelectTrigger id={id} aria-label={label} className="w-full min-w-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value="__empty">未填写</SelectItem>
          {value && !options.includes(value) && <SelectItem value={value}>{value}</SelectItem>}
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function HideField({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={`隐藏${label}`}
      title={`隐藏${label}`}
      onClick={onClick}
    >
      <EyeOff aria-hidden="true" />
    </Button>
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
  expanded,
  onToggle,
  onUpdate,
  onUpload,
  onRemoveAvatar,
  uploading,
}: {
  basics: BasicsSection;
  portrait: PortraitLayout;
  expanded: boolean;
  onToggle: () => void;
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

  const hiddenCustom = basics.custom_fields.filter((field) => !field.visible);
  function focusAfterHide(label: string, nextFocusId?: string) {
    setActiveMessage(`已隐藏${label}，再次添加可恢复原值。`);
    const target = nextFocusId && document.getElementById(nextFocusId);
    (target || addTrigger.current)?.focus({ preventScroll: true });
  }
  function restoreField(key: OptionalBasicField) {
    onUpdate({ visible_optional_fields: [...visibleKeys, key] });
    setActiveMessage(`已添加${HEADER_FIELD_LABELS[key]}`);
    requestAnimationFrame(() => document.getElementById(optionalFieldId(key))?.focus());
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
              requestAnimationFrame(() =>
                focusAfterHide(HEADER_FIELD_LABELS[key], `restore-${id}`)
              );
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
          <Input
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
    const hidden = keys.filter((key) => !visibleKeys.includes(key));
    return (
      <>
        {shown.length > 0 && <FieldGroup className={grid}>{shown.map(renderOptional)}</FieldGroup>}
        {hidden.length > 0 && (
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label={group === "profile" ? "添加个人资料" : "添加其他信息"}
          >
            {hidden.map((key) => (
              <Button
                key={key}
                id={`restore-${optionalFieldId(key)}`}
                type="button"
                variant="outline"
                size="sm"
                aria-label={`添加${HEADER_FIELD_LABELS[key]}`}
                onClick={() => restoreField(key)}
              >
                <Plus data-icon="inline-start" aria-hidden="true" />
                {HEADER_FIELD_LABELS[key]}
              </Button>
            ))}
          </div>
        )}
      </>
    );
  }
  return (
    <section id="section-basics" className="@container/basics min-w-0 scroll-mt-4">
      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={2} className="flex items-center gap-2">
            <UserRound className="size-4 shrink-0" aria-hidden="true" />
            基本信息
          </CardTitle>
          <CardAction>
            <SectionDisclosure
              title="基本信息"
              controls="basics-fields"
              expanded={expanded}
              onToggle={onToggle}
            />
          </CardAction>
        </CardHeader>
        <CardContent id="basics-fields" hidden={!expanded}>
          <FieldGroup className="gap-5">
            <FieldGroup className="grid min-w-0 grid-cols-1 gap-3 @min-[24rem]/basics:grid-cols-[minmax(0,.8fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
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
                  <Button
                    id="basics-avatar-upload"
                    aria-describedby={basics.avatar_url ? undefined : "avatar-hint"}
                    aria-label={
                      uploading ? "正在处理头像" : basics.avatar_url ? "更换头像" : "上传头像"
                    }
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploading}
                    onClick={() => avatarInput.current?.click()}
                  >
                    {uploading ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <ImageUp data-icon="inline-start" aria-hidden="true" />
                    )}
                    {uploading ? "处理中…" : basics.avatar_url ? "更换头像" : "上传头像"}
                  </Button>
                  {basics.avatar_url && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="移除头像"
                      title="移除头像"
                      onClick={() => {
                        onRemoveAvatar();
                        requestAnimationFrame(() =>
                          document.getElementById("basics-avatar-upload")?.focus()
                        );
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                </div>
                {!basics.avatar_url && (
                  <FieldDescription id="avatar-hint" className="self-start">
                    JPG、PNG 或 WebP，最大 5 MB
                  </FieldDescription>
                )}
                {basics.avatar_url && (
                  <ToggleGroup
                    variant="outline"
                    type="single"
                    size="sm"
                    aria-label="头像位置"
                    className="col-span-2 max-w-full flex-wrap self-start @min-[23rem]/basics:col-span-1 @min-[23rem]/basics:col-start-2"
                    value={basics.avatar_alignment ?? "right"}
                    onValueChange={(value: AvatarAlignment | "") => {
                      if (value) onUpdate({ avatar_alignment: value });
                    }}
                  >
                    <ToggleGroupItem value="template">跟随模板</ToggleGroupItem>
                    <ToggleGroupItem value="left" aria-label="左对齐" title="左对齐">
                      <AlignLeft aria-hidden="true" className="@min-[19rem]/basics:hidden" />
                      <span className="hidden @min-[19rem]/basics:inline">左对齐</span>
                    </ToggleGroupItem>
                    <ToggleGroupItem value="right" aria-label="右对齐" title="右对齐">
                      <AlignRight aria-hidden="true" className="@min-[19rem]/basics:hidden" />
                      <span className="hidden @min-[19rem]/basics:inline">右对齐</span>
                    </ToggleGroupItem>
                    <ToggleGroupItem value="hidden" aria-label="隐藏头像" title="隐藏头像">
                      <EyeOff aria-hidden="true" className="@min-[19rem]/basics:hidden" />
                      <span className="hidden @min-[19rem]/basics:inline">隐藏</span>
                    </ToggleGroupItem>
                  </ToggleGroup>
                )}
              </div>
            </Field>
            {optionalGroup("profile")}
            <FieldSet className="min-w-0 gap-3">
              <FieldLegend>求职意向</FieldLegend>
              <FieldGroup className={grid}>
                <Field>
                  <FieldLabel htmlFor="basics-job-status">
                    {HEADER_FIELD_LABELS.job_status}
                  </FieldLabel>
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
                  placeholder="例如 产品设计师"
                  label={HEADER_FIELD_LABELS.target_role}
                  maxLength={80}
                  value={basics.target_role}
                  onChange={(e) => onUpdate({ target_role: e.target.value })}
                />
                <LabeledInput
                  id="basics-expected-city"
                  placeholder="例如 上海、杭州"
                  label={HEADER_FIELD_LABELS.expected_city}
                  maxLength={60}
                  value={basics.expected_city}
                  onChange={(e) => onUpdate({ expected_city: e.target.value })}
                />
              </FieldGroup>
            </FieldSet>
            <FieldSet className="min-w-0 gap-3">
              <FieldLegend>其他信息</FieldLegend>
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
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => addCustom("自定义项", true)}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  自定义字段
                </Button>
                {(hiddenCustom.length > 0 || availablePresets.length > 0) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" ref={addTrigger} size="sm" variant="ghost">
                        更多信息
                        <ChevronDown data-icon="inline-end" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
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
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </FieldSet>
            <span className="sr-only" role="status">
              {activeMessage}
            </span>
          </FieldGroup>
        </CardContent>
      </Card>
    </section>
  );
}
