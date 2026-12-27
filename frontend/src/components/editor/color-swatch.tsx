import { DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";

export function ColorSwatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="ring-foreground/30 size-3 shrink-0 rounded-sm ring-1"
      style={{ backgroundColor: color || "currentColor" }}
    />
  );
}

export function ColorOption({ value, name }: { value: string; name: string }) {
  return (
    <DropdownMenuRadioItem value={value}>
      <ColorSwatch color={value} />
      {name}
    </DropdownMenuRadioItem>
  );
}
