import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SectionDisclosure({
  title,
  expanded,
  controls,
  onToggle,
}: {
  readonly title: string;
  readonly expanded: boolean;
  readonly controls: string;
  readonly onToggle: () => void;
}) {
  const label = `${expanded ? "收起" : "展开"}${title}`;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      {expanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
    </Button>
  );
}
