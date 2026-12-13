import { useState } from "react";
import { ArrowDown, ArrowUp, Check, EyeOff, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import type { ResumeSection } from "@/lib/contract/contract";
import { SectionIcon } from "./section-list";
import { SectionDisclosure } from "./section-disclosure";

export function SectionHeading({
  section,
  previous,
  next,
  expanded,
  toggle,
  move,
  rename,
  hide,
}: {
  section: ResumeSection;
  previous?: string;
  next?: string;
  expanded: boolean;
  toggle: () => void;
  move: (target: string) => void;
  rename: (value: string) => void;
  hide: () => void;
}) {
  const [name, setName] = useState<string | null>(null);
  const { title, id, type } = section;
  const close = () => {
    setName(null);
    requestAnimationFrame(() => document.getElementById("rename-" + id)?.focus());
  };
  if (name !== null)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) {
            rename(name.trim());
            close();
          }
        }}
      >
        <InputGroup>
          <InputGroupInput
            aria-label="章节名称"
            autoFocus
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !e.nativeEvent.isComposing) close();
            }}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton aria-label="保存章节名称" type="submit" disabled={!name.trim()}>
              <Check />
            </InputGroupButton>
            <InputGroupButton aria-label="取消重命名" type="button" onClick={close}>
              <X />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </form>
    );
  return (
    <div className="flex min-w-0 items-center justify-between gap-1">
      <h2 className="min-w-0 flex-1 text-base font-semibold">
        <button
          type="button"
          className="flex w-full items-center gap-2 text-left [&>svg]:size-4 [&>svg]:shrink-0"
          aria-expanded={expanded}
          aria-controls={"section-body-" + id}
          onClick={toggle}
        >
          <SectionIcon type={type} />
          <span className="truncate" title={title}>
            {title}
          </span>
        </button>
      </h2>
      <div className="hidden items-center sm:flex">
        <Button
          variant="ghost"
          size="icon-sm"
          title="上移"
          aria-label={"上移" + title}
          disabled={!previous}
          onClick={() => previous && move(previous)}
        >
          <ArrowUp />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="下移"
          aria-label={"下移" + title}
          disabled={!next}
          onClick={() => next && move(next)}
        >
          <ArrowDown />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="隐藏并保留内容"
          aria-label={"隐藏" + title}
          onClick={hide}
        >
          <EyeOff />
        </Button>
      </div>
      <Button
        variant="ghost"
        id={"rename-" + id}
        size="icon-sm"
        title="重命名"
        aria-label={"重命名" + title}
        onClick={() => setName(title)}
      >
        <Pencil />
      </Button>
      <SectionDisclosure
        title={title}
        expanded={expanded}
        controls={"section-body-" + id}
        onToggle={toggle}
      />
    </div>
  );
}
