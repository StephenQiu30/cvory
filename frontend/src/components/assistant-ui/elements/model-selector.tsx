"use client";

// assistant-ui/elements-model-selector (Radix), controlled model and unfiltered list.
// https://www.assistant-ui.com/elements/model-selector
import { createContext, useContext, useState, type ComponentProps, type ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Text } from "@/components/ui/typeset";

export type ModelOption = {
  id: string;
  name: string;
};

type ModelSelectorRootProps = {
  models: readonly ModelOption[];
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
};

type ModelSelectorContextValue = {
  models: readonly ModelOption[];
  value: string;
  setValue: (value: string) => void;
  setOpen: (open: boolean) => void;
};

const ModelSelectorContext = createContext<ModelSelectorContextValue | null>(null);

function useModelSelectorContext() {
  const ctx = useContext(ModelSelectorContext);
  if (!ctx) {
    throw new Error("ModelSelector sub-components must be used within ModelSelector.Root");
  }
  return ctx;
}

export function ModelSelectorRoot({
  models,
  value,
  onValueChange,
  children,
}: ModelSelectorRootProps) {
  const [open, setOpen] = useState(false);
  const contextValue = { models, value, setValue: onValueChange, setOpen };

  return (
    <ModelSelectorContext.Provider value={contextValue}>
      <Popover open={open} onOpenChange={setOpen}>
        {children}
      </Popover>
    </ModelSelectorContext.Provider>
  );
}

export function ModelSelectorTrigger({
  disabled,
}: Pick<ComponentProps<typeof Button>, "disabled">) {
  const { value, setOpen } = useModelSelectorContext();
  return (
    <PopoverTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        disabled={disabled}
        data-slot="model-selector-trigger"
        role="combobox"
        aria-label={"选择模型，当前为 " + value}
        aria-haspopup="listbox"
        className="mobile-control h-auto min-h-8 max-w-full py-1"
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <Text as="span" data-slot="model-selector-value" preserve className="min-w-0 text-start">
          {value}
        </Text>
        <ChevronDownIcon data-icon="inline-end" />
      </Button>
    </PopoverTrigger>
  );
}

export function ModelSelectorContent() {
  const { value, models } = useModelSelectorContext();
  return (
    <PopoverContent
      data-slot="model-selector-content"
      align="start"
      aria-label="可用模型"
      sideOffset={6}
      collisionPadding={16}
      className="max-w-(--radix-popover-content-available-width) p-0 ring-0"
    >
      <Command defaultValue={value} label="可用模型" shouldFilter={false}>
        {/* The read-only focus anchor keeps cmdk keyboard navigation without a search field. */}
        <div className="sr-only">
          <CommandInput readOnly aria-label="模型" />
        </div>
        <CommandList
          data-slot="model-selector-list"
          label="可用模型"
          className="max-h-[min(18rem,calc(var(--radix-popover-content-available-height)-0.5rem))]"
        >
          <CommandGroup>
            {models.map((model) => (
              <ModelSelectorItem key={model.id} model={model} />
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  );
}

function ModelSelectorItem({ model }: { model: ModelOption }) {
  const { value, setValue, setOpen } = useModelSelectorContext();
  const isSelected = value === model.id;

  return (
    <CommandItem
      data-slot="model-selector-item"
      value={model.id}
      data-checked={isSelected}
      aria-current={isSelected}
      className="mobile-control"
      onSelect={() => {
        setValue(model.id);
        setOpen(false);
      }}
    >
      <Text as="span" preserve className="min-w-0">
        {model.name}
      </Text>
    </CommandItem>
  );
}
