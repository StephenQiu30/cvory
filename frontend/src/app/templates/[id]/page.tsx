import { BasicLayout } from "@/components/layout/basic-layout";
import { StructuredData } from "@/components/layout/structured-data";
import { TemplateDetailPreview } from "@/components/templates/template-detail-preview";
import { notFound } from "next/navigation";
import { siteName } from "@/lib/site/content";
import { getSite, publicMetadata } from "@/lib/site/metadata";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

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
  const query = await searchParams;
  const fromResumes = query.from === "resumes";
  const { origin } = await getSite();
  return (
    <BasicLayout currentPage={fromResumes ? "/resumes" : undefined}>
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
      <TemplateDetailPreview
        preset={preset}
        fromResumes={fromResumes}
        example={query.example === "graduate" ? "graduate" : "career"}
      />
    </BasicLayout>
  );
}
