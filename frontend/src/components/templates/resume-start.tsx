"use client";

import BlurText from "@/components/react-bits/BlurText";
import Magnet from "@/components/react-bits/Magnet";
import CardSwap, { Card } from "@/components/react-bits/CardSwap";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";
import { TemplateSample } from "./template-sample";
import Link from "next/link";
import { useDeferredValue, useMemo, useState, useSyncExternalStore } from "react";
import { ArrowRight, ArrowUpRight, History } from "lucide-react";
import { IntroHeading } from "@/components/layout/headings";
import { Button } from "@/components/ui/button";
import {
  getStoredAuthSession,
  subscribeAuthSession,
  getServerAuthSession,
} from "@/lib/auth-session";
import {
  getLocalDraftsSnapshot,
  getLocalDraftsServerSnapshot,
  subscribeLocalDrafts,
} from "@/lib/storage/local-drafts";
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
function HeroTitle({ starter }: { starter: Example }) {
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
    <div className="relative">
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
      {motion && wide && (
        <div
          inert
          aria-hidden="true"
          className="absolute -top-16 right-[9%] h-56 w-80 overflow-clip"
        >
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
        </div>
      )}
    </div>
  );
}
function ResumeShortcut() {
  const session = useSyncExternalStore(
    subscribeAuthSession,
    getStoredAuthSession,
    getServerAuthSession
  );
  const recent = useSyncExternalStore(
    subscribeLocalDrafts,
    getLocalDraftsSnapshot,
    getLocalDraftsServerSnapshot
  )[0];

  if (!recent && !session) {
    return (
      <Button variant="ghost" asChild className="hidden sm:inline-flex">
        <a href="#templates">
          浏览简历模板
          <ArrowRight data-icon="inline-end" />
        </a>
      </Button>
    );
  }
  return (
    <div className="min-w-0 sm:max-w-80" data-nosnippet>
      <Button asChild variant="link" size="sm" className="max-w-full max-[821px]:min-h-11">
        <Link href={session ? "/resumes" : "/resume/" + recent.id}>
          <History data-icon="inline-start" />
          <span className="truncate">
            {session ? "继续编辑我的简历" : "继续编辑「" + recent.title + "」"}
          </span>
          <ArrowRight data-icon="inline-end" />
        </Link>
      </Button>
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
      <HeroTitle starter={starter} />
      <div className="mt-6 mb-10 flex flex-wrap items-center gap-3 sm:mt-9 sm:mb-16 lg:mb-20">
        <div className="mr-auto flex items-center gap-3">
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
            className="max-[821px]:min-h-11"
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
        <ResumeShortcut />
      </div>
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
