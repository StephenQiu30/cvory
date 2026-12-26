import { FieldSelect } from "@/components/shared/form-controls";
import { SelectItem } from "@/components/ui/select";
import type { SupportedTemplateId } from "@/lib/contract/contract";
import { RESUME_TEMPLATE_PRESETS as templates } from "@/lib/templates/presets";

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
  return (
    <FieldSelect
      value={value}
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
          <span className="text-muted-foreground shrink-0 tabular-nums">
            {templates.findIndex((item) => item.id === value) + 1} / {templates.length}
          </span>
        )
      }
    >
      {templates.map(({ id, name, badge }) => (
        <SelectItem key={id} value={id}>
          {name}
          {!showPosition && " · " + badge}
        </SelectItem>
      ))}
    </FieldSelect>
  );
}
