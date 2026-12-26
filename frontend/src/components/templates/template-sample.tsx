import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import type { ResumeTemplatePreset } from "@/lib/templates/presets";
import type { Example } from "@/lib/templates/samples";

export function TemplateSample({
  preset,
  example = "career",
  priority = false,
}: {
  preset: ResumeTemplatePreset;
  example?: Example;
  priority?: boolean;
}) {
  return (
    <Image
      src={`/templates/${example === "graduate" ? "graduate-" : ""}${preset.id}.webp`}
      alt={`${preset.name}简历纸样，${preset.tagline}`}
      width={960}
      height={1358}
      unoptimized
      preload={priority}
      className="block h-auto w-full bg-white"
    />
  );
}

export function TemplateBadge({ preset }: { preset: ResumeTemplatePreset }) {
  return <Badge variant="secondary">{preset.badge}</Badge>;
}
