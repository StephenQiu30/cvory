"use client";

import BlurText from "@/components/react-bits/BlurText";
import Magnet from "@/components/react-bits/Magnet";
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
    <div className="mb-10 flex items-center justify-between gap-6 sm:mb-16 lg:mb-20">
      <div>
        <IntroHeading id="studio-title" tabIndex={-1}>
          {["写下你的经历，", "实时预览简历排版。"].map((text, i) =>
            motion ? (
              <BlurText
                key={text}
                text={text}
                animateBy="letters"
                direction="bottom"
                delay={i ? 65 : 45}
                blur={12}
                distance={26}
                stepDuration={0.32}
              />
            ) : (
              <span key={text} className="block">
                {text}
              </span>
            )
          )}
        </IntroHeading>
        {children}
      </div>
      <div inert aria-hidden="true" className="hidden h-56 w-64 shrink-0 overflow-clip lg:block">
        {motion && wide && (
          <CardSwap
            width={132}
            height={187}
            cardDistance={50}
            verticalDistance={14}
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
        )}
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
    <section aria-labelledby="studio-title" className="scroll-mt-16 pt-12 sm:pt-16 lg:pt-24">
      <HeroTitle starter={starter}>
        {" "}
        <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-9">
          <Magnet padding={12} magnetStrength={16} maxOffset={3}>
            <UseTemplateButton
              templateId={templateId}
              prominent
              label="新建简历"
              starter={starter}
              icon={ArrowUpRight}
            />
          </Magnet>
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
      <div data-paper-stack="studio" className="relative isolate rounded-xl">
        {children}
      </div>
    </section>
  );
}
