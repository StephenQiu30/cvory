import { DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";

export function ColorSwatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="size-3 shrink-0 rounded-sm"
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
