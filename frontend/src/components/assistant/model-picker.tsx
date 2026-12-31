"use client";

import {
  ModelSelectorContent,
  ModelSelectorRoot,
  ModelSelectorTrigger,
} from "@/components/assistant-ui/elements/model-selector";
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
  if (!models || models.length < 2)
    return (
      <Text as="span" preserve>
        {model}
      </Text>
    );
  return (
    <ModelSelectorRoot
      models={models.map((id) => ({ id, name: id }))}
      value={model}
      onValueChange={(id) => {
        if (!disabled && id !== model) onChange(id);
      }}
    >
      <ModelSelectorTrigger disabled={disabled} />
      <ModelSelectorContent />
    </ModelSelectorRoot>
  );
}
