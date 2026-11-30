import Image from "next/image";
import type { ResumeTemplatePreset } from "@/lib/templates/presets";

export function TemplateSample({
  preset,
  priority = false,
}: {
  preset: ResumeTemplatePreset;
  priority?: boolean;
}) {
  return (
    <Image
      src={`/templates/${preset.id}.webp`}
      alt={`${preset.name}简历纸样，${preset.tagline}`}
      width={960}
      height={1358}
      unoptimized
      preload={priority}
      className="block h-auto w-full bg-white"
    />
  );
}
