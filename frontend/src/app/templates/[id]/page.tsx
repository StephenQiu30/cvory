import Link from "next/link";
import { notFound } from "next/navigation";
import { BasicLayout } from "@/components/layout/basic-layout";
import { StructuredData } from "@/components/layout/structured-data";
import { Button } from "@/components/ui/button";
import { PaperPreview } from "@/components/preview/paper-preview";
import { TemplateSample } from "@/components/templates/template-sample";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import { siteName } from "@/lib/site/content";
import { getSite, publicMetadata } from "@/lib/site/metadata";
import { FICTIONAL_SAMPLE_RESUME, RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

type TemplatePageProps = PageProps<"/templates/[id]">;

function findTemplate(id: string) {
  const preset = RESUME_TEMPLATE_PRESETS.find((template) => template.id === id);
  if (!preset) notFound();
  return preset;
}

export async function generateMetadata({ params }: TemplatePageProps) {
  const preset = findTemplate((await params).id);
  return publicMetadata(
    `/templates/${preset.id}`,
    `${preset.name} · 免费中文简历模板 · ${siteName}`,
    `${preset.name}简历模板：${preset.tagline}。适用场景：${preset.scenario}。查看 A4 纸样，在线编辑并免费下载。`
  );
}

export default async function TemplatePreview({ params, searchParams }: TemplatePageProps) {
  const preset = findTemplate((await params).id);
  const fromResumes = (await searchParams).from === "resumes";
  const { origin } = await getSite();
  return (
    <BasicLayout
      currentPage={fromResumes ? "/resumes" : "/"}
      loginReturnTo={fromResumes ? `/templates/${preset.id}?from=resumes` : undefined}
    >
      <StructuredData
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: siteName, item: `${origin}/` },
            {
              "@type": "ListItem",
              position: 2,
              name: preset.name,
              item: `${origin}/templates/${preset.id}`,
            },
          ],
        }}
      />
      <div className="grid gap-8 md:grid-cols-[2fr_3fr] md:items-start md:gap-12">
        <section className="flex flex-col items-start gap-5 md:sticky md:top-8">
          <Button asChild variant="ghost" size="sm">
            <Link href={`${fromResumes ? "/resumes" : "/"}#${preset.id}`}>
              {fromResumes ? "返回我的简历" : "返回模板库"}
            </Link>
          </Button>
          <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">{preset.name}</h1>
          <div className="grid gap-2">
            <p>{preset.tagline}。</p>
            <p className="text-muted-foreground text-sm">适用场景 · {preset.scenario}</p>
          </div>
          <UseTemplateButton templateId={preset.id} />
        </section>
        <div className="bg-muted/60 rounded-lg p-4 md:p-6">
          <div className="shadow-sm" data-nosnippet>
            <PaperPreview
              templateId={preset.id}
              content={FICTIONAL_SAMPLE_RESUME.content}
              linkProfiles={false}
              placeholder={<TemplateSample preset={preset} priority />}
            />
          </div>
        </div>
      </div>
    </BasicLayout>
  );
}
