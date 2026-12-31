import { Text } from "@/components/ui/typeset";
import { FieldSelect } from "@/components/shared/form-controls";
import { SelectItem } from "@/components/ui/select";
import type { SupportedTemplateId } from "@/lib/contract/contract";
import { getTemplatePreset, RESUME_TEMPLATE_PRESETS as templates } from "@/lib/templates/presets";

export function TemplateSelect({
  id,
  label,
  value,
  onValueChange,
  showPosition,
  disabled,
  className,
}: {
  id?: string;
  label?: string;
  value: SupportedTemplateId;
  onValueChange: (id: SupportedTemplateId) => void;
  showPosition?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const optionLabel = ({ name, badge }: (typeof templates)[number]) =>
    showPosition ? name : `${name} · ${badge}`;
  return (
    <FieldSelect
      value={value}
      displayValue={getTemplatePreset(value).name}
      disabled={disabled}
      onValueChange={(id) => {
        const template = templates.find((item) => item.id === id);
        if (template) onValueChange(template.id);
      }}
      id={id}
      label={label}
      className={className}
      suffix={
        showPosition && (
          <Text as="span" muted className="shrink-0 tabular-nums">
            {templates.findIndex((item) => item.id === value) + 1} / {templates.length}
          </Text>
        )
      }
    >
      {templates.map((template) => (
        <SelectItem key={template.id} value={template.id}>
          {optionLabel(template)}
        </SelectItem>
      ))}
    </FieldSelect>
  );
}
