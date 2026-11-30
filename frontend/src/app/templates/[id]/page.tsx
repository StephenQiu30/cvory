import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BasicLayout } from "@/components/layout/basic-layout";
import { Button } from "@/components/ui/button";
import { PaperPreview } from "@/components/preview/paper-preview";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import { FICTIONAL_SAMPLE_RESUME, RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

export default async function TemplatePreview({ params }: PageProps<"/templates/[id]">) {
  const { id } = await params;
  const preset = RESUME_TEMPLATE_PRESETS.find((template) => template.id === id);
  if (!preset) notFound();
  return (
    <BasicLayout currentPage="/">
      <div className="grid gap-8 md:grid-cols-[2fr_3fr] md:items-start md:gap-12">
        <section className="flex flex-col items-start gap-5 md:sticky md:top-8">
          <Button asChild variant="ghost" size="sm">
            <Link href={`/#${preset.id}`}>
              <ArrowLeft data-icon="inline-start" />
              返回模板库
            </Link>
          </Button>
          <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">{preset.name}</h1>
          <p className="text-muted-foreground">{preset.tagline}</p>
          <UseTemplateButton templateId={preset.id} />
        </section>
        <div className="bg-muted p-4 md:p-8">
          <PaperPreview
            templateId={preset.id}
            content={FICTIONAL_SAMPLE_RESUME.content}
            linkProfiles={false}
          />
        </div>
      </div>
    </BasicLayout>
  );
}
