import type { ComponentProps } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Item, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { PaperCover } from "@/components/preview/paper-frame";
import type { ResumeTemplatePreset } from "@/lib/templates/presets";
import type { Example } from "@/lib/templates/samples";
import { cn } from "@/lib/utils";
import { TemplateSample } from "./template-sample";
import { UseTemplateButton } from "./use-template-button";

type CoverProps = Pick<ComponentProps<typeof PaperCover>, "href" | "onNavigate"> & {
  preset: ResumeTemplatePreset;
  example?: Example;
  inLibrary?: boolean;
};

export function TemplateCover({ preset, example, inLibrary, ...link }: CoverProps) {
  return (
    <PaperCover
      {...link}
      label={inLibrary ? `预览与排版：${preset.name}` : `放大${preset.name}纸样`}
      size="template"
    >
      <TemplateSample preset={preset} example={example} />
    </PaperCover>
  );
}

export function templateGrid(count: number) {
  return cn(
    "grid w-full gap-x-3 gap-y-4 sm:gap-6",
    count === 3 ? "sm:grid-cols-3" : "grid-cols-2",
    count > 3 && "min-[821px]:grid-cols-4"
  );
}

export function TemplateTile({ hidden, ...cover }: CoverProps & { hidden?: boolean }) {
  const { preset, href, onNavigate, inLibrary } = cover;
  return (
    <li id={preset.id} hidden={hidden} className="flex min-w-0 scroll-mt-24 flex-col gap-1">
      <TemplateCover {...cover} />
      <Item className="@container">
        <ItemContent>
          <ItemTitle>
            <h3>
              <Link
                href={href}
                onNavigate={onNavigate}
                tabIndex={-1}
                className="inline-flex items-center gap-1 hover:underline"
              >
                {preset.name}
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            </h3>
          </ItemTitle>
          <ItemDescription className="text-balance">
            {preset.scenario.split(" · ")[0]}
          </ItemDescription>
        </ItemContent>
        <UseTemplateButton
          templateId={preset.id}
          starter={cover.example}
          className={inLibrary ? "w-full @min-[13rem]:w-auto" : "hidden @min-[13rem]:inline-flex"}
        />
      </Item>
    </li>
  );
}
