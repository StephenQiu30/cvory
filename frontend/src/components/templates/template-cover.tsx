import type { ComponentProps } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  onPreview?: (id: ResumeTemplatePreset["id"]) => void;
  onTry?: (id: ResumeTemplatePreset["id"]) => void;
};

export function TemplateCover({ preset, example, inLibrary, onTry, ...link }: CoverProps) {
  return (
    <PaperCover
      {...link}
      label={
        onTry
          ? `用${preset.name}预览我的内容`
          : inLibrary
            ? `预览与排版：${preset.name}`
            : `放大${preset.name}纸样`
      }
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

export function TemplateTile({ hidden, onPreview, ...cover }: CoverProps & { hidden?: boolean }) {
  const { preset, href, onTry, inLibrary } = cover;
  const onNavigate: CoverProps["onNavigate"] = onTry
    ? (event) => {
        event.preventDefault();
        onTry(preset.id);
      }
    : cover.onNavigate;
  return (
    <li id={preset.id} hidden={hidden} className="flex min-w-0 scroll-mt-24 flex-col gap-1">
      <TemplateCover {...cover} onNavigate={onNavigate} />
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
        {onPreview && (
          <Button variant="outline" onClick={() => onPreview(preset.id)}>
            试排
          </Button>
        )}
        {onTry ? (
          <Button
            variant="secondary"
            onClick={() => onTry(preset.id)}
            className="hidden @min-[13rem]:inline-flex"
          >
            试排
          </Button>
        ) : (
          <UseTemplateButton
            templateId={preset.id}
            starter={cover.example}
            className={inLibrary ? "w-full @min-[13rem]:w-auto" : "hidden @min-[13rem]:inline-flex"}
          />
        )}
      </Item>
    </li>
  );
}
