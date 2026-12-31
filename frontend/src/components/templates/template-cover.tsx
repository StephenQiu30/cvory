import { Heading } from "@/components/ui/typeset";
import type { ComponentProps } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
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
      size={inLibrary ? "template" : "showcase"}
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
      <Item size="xs" className="@container">
        <ItemContent className="min-w-20">
          <ItemTitle>
            <Heading as="h3">
              <Link href={href} onNavigate={onNavigate} tabIndex={-1} className="hover:underline">
                {preset.name}
              </Link>
            </Heading>
            <ItemMedia variant="icon">
              <ArrowUpRight aria-hidden />
            </ItemMedia>
          </ItemTitle>
          <ItemDescription className="text-balance">
            {preset.scenario.split(" · ")[0]}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          {onPreview && (
            <Button
              variant="outline"
              className="mobile-control"
              onClick={() => onPreview(preset.id)}
            >
              试排
            </Button>
          )}
          {onTry ? (
            <Button variant="secondary" onClick={() => onTry(preset.id)} className="mobile-control">
              试排
            </Button>
          ) : (
            <UseTemplateButton
              templateId={preset.id}
              starter={cover.example}
              className={cn(!inLibrary && "hidden @min-[14rem]:inline-flex")}
            />
          )}
        </ItemActions>
      </Item>
    </li>
  );
}
