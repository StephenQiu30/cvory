import { Plus } from "lucide-react";
import { PaperFrame } from "@/components/preview/paper-frame";
import { getTemplatePreset } from "@/lib/templates/presets";
import { TemplateSample } from "./template-sample";

export function ImportIllustration() {
  return (
    <div aria-hidden className="relative my-2 h-16 w-20">
      <PaperFrame className="absolute top-1 left-0 w-11 -rotate-12">
        <TemplateSample preset={getTemplatePreset("chinese-letter")} />
      </PaperFrame>
      <PaperFrame className="absolute right-1 w-11 rotate-6">
        <TemplateSample preset={getTemplatePreset("classic-single")} />
      </PaperFrame>
      <span className="bg-secondary text-secondary-foreground absolute -top-2 -right-2 grid size-6 place-items-center rounded-full">
        <Plus className="size-4" />
      </span>
    </div>
  );
}
