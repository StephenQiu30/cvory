"use client";

import { ComposerModelTrigger } from "@/components/assistant-ui/elements/composer";
import { ActionMenuContent } from "@/components/shared/action-menu";
import {
  DropdownMenu,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Text } from "@/components/ui/typeset";

export function ModelPicker({
  policy,
  disabled,
  onChange,
}: {
  policy: API.AgentPolicy;
  disabled: boolean;
  onChange: (model: string) => void;
}) {
  const { model, models } = policy;
  if (!models || models.length < 2) return <Text as="span">{model}</Text>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <ComposerModelTrigger aria-label={"选择模型，当前为 " + model} model={model} />
      </DropdownMenuTrigger>
      <ActionMenuContent align="start" aria-label="可用模型" className="w-64">
        <DropdownMenuRadioGroup
          value={model}
          onValueChange={(entry) => {
            if (entry !== model) onChange(entry);
          }}
        >
          {models.map((entry) => (
            <DropdownMenuRadioItem key={entry} value={entry} className="wrap-anywhere">
              {entry}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </ActionMenuContent>
    </DropdownMenu>
  );
}
