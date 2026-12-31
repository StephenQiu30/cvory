"use client";

import { Text } from "@/components/ui/typeset";
import BlurText from "@/components/react-bits/BlurText";
import CardSwap, { Card } from "@/components/react-bits/CardSwap";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";
import { TemplateSample } from "./template-sample";
import { useDeferredValue, useMemo, useState, useSyncExternalStore } from "react";
import { ArrowUpRight } from "lucide-react";
import { IntroHeading } from "@/components/layout/headings";
import { Button } from "@/components/ui/button";
import type { SupportedTemplateId } from "@/lib/contract/contract";
import type { Example } from "@/lib/templates/samples";
import { readPastedResume } from "@/lib/storage/read-import";
import { ResumeComposer } from "./resume-composer";
import { UseTemplateButton } from "./use-template-button";
import { PaperPreview } from "@/components/preview/paper-preview";
import { TemplateSelect } from "./template-select";
import { PaperFrame } from "@/components/preview/paper-frame";
import { cn } from "@/lib/utils";

const motionQuery = "(prefers-reduced-motion: no-preference)";
const wideQuery = "(min-width: 1024px)";
function subscribeDisplay(update: () => void) {
  const media = [matchMedia(motionQuery), matchMedia(wideQuery)];
  media.forEach((m) => m.addEventListener("change", update));
  return () => media.forEach((m) => m.removeEventListener("change", update));
}
function HeroTitle({ starter, children }: { starter: Example; children: React.ReactNode }) {
  const [playing, setPlaying] = useState(true);
  const motion = useSyncExternalStore(
    subscribeDisplay,
    () => matchMedia(motionQuery).matches,
    () => false
  );
  const wide = useSyncExternalStore(
    subscribeDisplay,
    () => matchMedia(wideQuery).matches,
    () => false
  );
  return (
    <div className="mb-6 flex items-center justify-between gap-6 sm:mb-8">
      <div>
        <IntroHeading id="studio-title" tabIndex={-1}>
          {["写下你的经历，", "实时预览简历排版。"].map((text, i) =>
            motion ? (
              <BlurText
                key={text}
                text={text}
                animateBy="letters"
                direction="bottom"
                delay={i ? 42 : 30}
                blur={12}
                distance={26}
                stepDuration={0.32}
              />
            ) : (
              <Text as="span" key={text} className="block">
                {text}
              </Text>
            )
          )}
        </IntroHeading>
        {children}
      </div>
      <div inert aria-hidden="true" className="hidden h-48 w-80 shrink-0 overflow-clip lg:block">
        {wide && motion ? (
          <CardSwap
            width={116}
            height={164}
            cardDistance={56}
            verticalDistance={12}
            skewAmount={3}
            visibleCards={3}
            cardRadius={5}
            delay={2100}
            autoplay={playing}
            onChange={(index) => {
              if (index === 0) setPlaying(false);
            }}
            draggable={false}
            theme="light"
          >
            {RESUME_TEMPLATE_PRESETS.slice(0, 3).map((preset, index) => (
              <Card key={preset.id}>
                <TemplateSample priority={index === 0} preset={preset} example={starter} />
              </Card>
            ))}
          </CardSwap>
        ) : wide ? (
          <PaperFrame className="mx-auto w-32">
            <TemplateSample preset={RESUME_TEMPLATE_PRESETS[0]} example={starter} />
          </PaperFrame>
        ) : null}
      </div>
    </div>
  );
}
export function ResumeStart({
  children,
  templateId,
  starter,
  onTemplateChange,
  onWritingChange,
}: {
  children: React.ReactNode;
  templateId: SupportedTemplateId;
  starter: Example;
  onTemplateChange: (id: SupportedTemplateId) => void;
  onWritingChange: (editing: boolean) => void;
}) {
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const preview = useMemo(() => {
    if (!deferred.trim()) return undefined;
    try {
      return readPastedResume(deferred);
    } catch {
      // An incomplete heading has no visible content. Never mix the example into user text.
      return null;
    }
  }, [deferred]);
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="studio-title" className="scroll-mt-16 pt-8 sm:pt-10">
      <HeroTitle starter={starter}>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <UseTemplateButton
            templateId={templateId}
            prominent
            label="新建简历"
            starter={starter}
            icon={ArrowUpRight}
          />
          <Button
            variant="outline"
            size="lg"
            className="mobile-control"
            aria-expanded={open}
            aria-controls="import-form"
            onClick={() => {
              setOpen(!open);
              onWritingChange(!open && Boolean(text.trim()));
            }}
          >
            {open ? "收起导入" : "导入简历"}
          </Button>
        </div>
      </HeroTitle>

      <div
        id="import-form"
        className={cn(open && "mb-6 grid items-center gap-6 md:grid-cols-[2fr_1fr]")}
      >
        <div>
          <ResumeComposer
            expanded={open}
            onExpand={() => {
              setOpen(true);
              onWritingChange(Boolean(text.trim()));
            }}
            templateId={templateId}
            text={text}
            preview={preview}
            onTextChange={(value) => {
              setText(value);
              onWritingChange(Boolean(value.trim()));
            }}
          />
          {open && (
            <TemplateSelect
              value={templateId}
              onValueChange={onTemplateChange}
              label="新建与导入版式"
              showPosition
              className="mt-3"
            />
          )}
        </div>
        {open && preview && (
          <div className="max-h-80 overflow-auto" data-nosnippet>
            <PaperFrame>
              <PaperPreview
                templateId={templateId}
                content={preview.review.content}
                linkProfiles={false}
              />
            </PaperFrame>
          </div>
        )}
      </div>
      {children}
    </section>
  );
}
