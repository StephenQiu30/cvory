import { useRef, useState } from "react";
import { EyeOff, Trash2 } from "lucide-react";
import type { PortraitLayout } from "@/lib/templates/presets";
import { ResumePortrait } from "@/components/preview/resume-portrait";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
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

const grid = "grid grid-cols-1 items-end gap-x-3 gap-y-4 sm:grid-cols-3";

interface OptionalFieldSpec {
  group: "profile" | "other";
  type?: "url";
  options?: readonly string[];
  maxLength: number;
}
const fields: Record<OptionalBasicField, OptionalFieldSpec> = {
  gender: { group: "profile", options: ["男", "女"], maxLength: 20 },
  age: { group: "profile", maxLength: 20 },
  github: { group: "profile", type: "url", maxLength: 200 },
  wechat: { group: "profile", maxLength: 80 },
  degree: { group: "other", maxLength: 40 },
  website: { group: "other", type: "url", maxLength: 200 },
  location: { group: "other", maxLength: 80 },
  expected_salary: { group: "other", maxLength: 60 },
  work_years: { group: "other", maxLength: 40 },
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

const quickFields: readonly OptionalBasicField[] = ["location", "expected_salary", "work_years"];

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
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] items-end gap-2">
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
    </div>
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
  const hiddenKeys = OPTIONAL_BASIC_FIELDS.filter((key) => !visibleKeys.includes(key));
  const menuKeys = hiddenKeys.filter((key) => !quickFields.includes(key));
  const hiddenCustom = basics.custom_fields.filter((field) => !field.visible);
  function focusAfterHide(label: string, nextFocusId?: string) {
    setActiveMessage(`已隐藏${label}，再次添加可恢复原值。`);
    const target = nextFocusId && document.getElementById(nextFocusId);
    (target || addTrigger.current)?.focus({ preventScroll: true });
  }
  function restoreField(key: OptionalBasicField) {
    onUpdate({ visible_optional_fields: [...visibleKeys, key] });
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
    focusAfterMenu.current = editLabel ? `basics-custom-name-${id}` : `basics-custom-${id}`;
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
              const neighbour = visibleKeys.find(
                (item) => item !== key && fields[item].group === spec.group
              );
              focusAfterHide(
                HEADER_FIELD_LABELS[key],
                neighbour ? optionalFieldId(neighbour) : "basics-job-status"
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
            value={basics[key]}
            maxLength={spec.maxLength}
            onChange={(e) => change(e.target.value)}
          />
        )}
      </Field>
    );
  }
  function optionalGroup(group: "profile" | "other") {
    const keys = OPTIONAL_BASIC_FIELDS.filter(
      (key) => fields[key].group === group && visibleKeys.includes(key)
    );
    return keys.length > 0 && <FieldGroup className={grid}>{keys.map(renderOptional)}</FieldGroup>;
  }
  return (
    <section id="section-basics" className="flex scroll-mt-32 flex-col gap-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[26px] leading-[38px] font-semibold xl:text-[30px] xl:leading-[44px]">
          基本信息
        </h2>
        <SectionDisclosure
          title="基本信息"
          controls="basics-fields"
          expanded={expanded}
          onToggle={onToggle}
        />
      </div>
      <div id="basics-fields" hidden={!expanded}>
        <FieldGroup className="gap-6">
          <FieldGroup className={grid}>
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
              label={HEADER_FIELD_LABELS.email}
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              maxLength={120}
              value={basics.email}
              onChange={(e) => onUpdate({ email: e.target.value })}
            />
          </FieldGroup>

          <Field className="@container">
            <FieldLabel htmlFor="basics-avatar-upload">头像</FieldLabel>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2">
              <div className={basics.avatar_url ? "@min-[21rem]:row-span-2" : undefined}>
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
              <div className="flex items-center gap-1">
                <Button
                  id="basics-avatar-upload"
                  aria-label={
                    uploading ? "正在处理头像" : basics.avatar_url ? "更换头像" : "上传头像"
                  }
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploading}
                  onClick={() => avatarInput.current?.click()}
                >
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
                      document.getElementById("basics-avatar-upload")?.focus();
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </div>
              {basics.avatar_url && (
                <ToggleGroup
                  type="single"
                  size="sm"
                  aria-label="头像位置"
                  className="col-span-2 max-w-full flex-wrap @min-[21rem]:col-span-1 @min-[21rem]:col-start-2"
                  value={basics.avatar_alignment ?? "right"}
                  onValueChange={(value: AvatarAlignment | "") => {
                    if (value) onUpdate({ avatar_alignment: value });
                  }}
                >
                  <ToggleGroupItem value="template">跟随模板</ToggleGroupItem>
                  <ToggleGroupItem value="left">左对齐</ToggleGroupItem>
                  <ToggleGroupItem value="right">右对齐</ToggleGroupItem>
                  <ToggleGroupItem value="hidden">隐藏</ToggleGroupItem>
                </ToggleGroup>
              )}
            </div>
          </Field>
          {optionalGroup("profile")}
          <FieldSet>
            <FieldLegend variant="label">求职意向</FieldLegend>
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
                label={HEADER_FIELD_LABELS.target_role}
                maxLength={80}
                value={basics.target_role}
                onChange={(e) => onUpdate({ target_role: e.target.value })}
              />
              <LabeledInput
                id="basics-expected-city"
                label={HEADER_FIELD_LABELS.expected_city}
                maxLength={60}
                value={basics.expected_city}
                onChange={(e) => onUpdate({ expected_city: e.target.value })}
              />
            </FieldGroup>
          </FieldSet>
          <FieldSet>
            <FieldLegend variant="label">其他信息</FieldLegend>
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
                    focusAfterHide(field.label);
                  }}
                />
              ))}
            <div className="flex flex-wrap gap-1">
              {quickFields
                .filter((key) => hiddenKeys.includes(key))
                .map((key) => (
                  <Button
                    key={key}
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      restoreField(key);
                      requestAnimationFrame(() =>
                        document.getElementById(optionalFieldId(key))?.focus()
                      );
                    }}
                  >
                    添加{HEADER_FIELD_LABELS[key]}
                  </Button>
                ))}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" ref={addTrigger} size="sm" variant="secondary">
                    添加字段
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
                  <DropdownMenuGroup>
                    {menuKeys.map((key) => (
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
                    {hiddenCustom.map((field) => (
                      <DropdownMenuItem
                        key={field.id}
                        onSelect={() => {
                          focusAfterMenu.current = `basics-custom-${field.id}`;
                          updateCustom(field.id, { visible: true });
                        }}
                      >
                        {field.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                  {(menuKeys.length > 0 || hiddenCustom.length > 0) && <DropdownMenuSeparator />}
                  <DropdownMenuGroup>
                    {availablePresets.length > 0 && (
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger>更多信息</DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                          <DropdownMenuGroup>
                            {availablePresets.map((label) => (
                              <DropdownMenuItem
                                key={label}
                                onSelect={() => addCustom(label, false)}
                              >
                                {label}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuGroup>
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    )}
                    <DropdownMenuItem onSelect={() => addCustom("自定义项", true)}>
                      自定义字段
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </FieldSet>
          <span className="sr-only" role="status">
            {activeMessage}
          </span>
        </FieldGroup>
      </div>
    </section>
  );
}
