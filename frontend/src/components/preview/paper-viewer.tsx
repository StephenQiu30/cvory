"use client";

import { useState, type ReactElement } from "react";
import { useScreenLayout } from "@/components/layout/use-screen-layout";
import { DialogPanel } from "@/components/shared/dialogs";
import { Dialog, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ResumeContent, SupportedTemplateId } from "@/lib/contract/contract";
import { PaperNavigation, usePaperPages } from "@/components/preview/paper-navigation";
import { PaperFrame, PaperViewport } from "./paper-frame";
import { PaperPreview } from "./paper-preview";

interface ViewerProps {
  title: string;
  templateId: SupportedTemplateId;
  content: ResumeContent;
}

export function PaperReader({ title, templateId, content }: ViewerProps) {
  const mobile = useScreenLayout() === "mobile";
  const [mode, setMode] = useState("read");
  const full = !mobile || mode === "paper";
  const { viewport, setMetrics, navigation } = usePaperPages(full);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {mobile && (
          <ToggleGroup
            type="single"
            aria-label="预览方式"
            value={mode}
            onValueChange={(value) => {
              if (value) setMode(value);
            }}
          >
            <ToggleGroupItem value="read" className="min-h-11">
              按屏阅读
            </ToggleGroupItem>
            <ToggleGroupItem value="paper" className="min-h-11">
              整页预览
            </ToggleGroupItem>
          </ToggleGroup>
        )}
        {full && <PaperNavigation {...navigation} />}
      </div>
      <PaperViewport className="bg-muted rounded-lg" ref={viewport} key={mode} aria-label={title}>
        <PaperFrame className="mx-auto w-full max-w-[210mm]">
          <PaperPreview
            templateId={templateId}
            content={content}
            fullPage={full}
            linkProfiles={false}
            onPageMetricsChange={setMetrics}
          />
        </PaperFrame>
      </PaperViewport>
    </>
  );
}

export function PaperViewer({ children, ...props }: ViewerProps & { children: ReactElement }) {
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogPanel size="paper" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
        </DialogHeader>
        <PaperReader {...props} />
      </DialogPanel>
    </Dialog>
  );
}
