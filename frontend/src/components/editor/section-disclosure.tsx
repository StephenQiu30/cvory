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
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={`${expanded ? "收起" : "展开"}${title}`}
      onClick={onToggle}
    >
      {expanded ? <ChevronUp /> : <ChevronDown />}
    </Button>
  );
}
