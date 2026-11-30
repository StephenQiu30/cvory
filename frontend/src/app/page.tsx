import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { BasicLayout } from "@/components/layout/basic-layout";
import { StructuredData } from "@/components/layout/structured-data";
import { ContinueDraft, TemplateGallery } from "@/components/templates/template-gallery";
import { TemplateSample } from "@/components/templates/template-sample";
import { ResumeImportDialog } from "@/components/templates/resume-import-dialog";
import { Button } from "@/components/ui/button";
import { homeTitle, homeDescription, resumeQuestions, siteName } from "@/lib/site/content";
import { getSite, publicMetadata } from "@/lib/site/metadata";
import { getTemplatePreset } from "@/lib/templates/presets";

export function generateMetadata() {
  return publicMetadata("/", homeTitle, homeDescription);
}

export default async function HomePage() {
  const { origin } = await getSite();
  const url = `${origin}/`;
  const classic = getTemplatePreset("classic-single");
  return (
    <BasicLayout currentPage="/">
      <StructuredData
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              "@id": `${url}#website`,
              url,
              name: siteName,
              alternateName: ["简序", "CVory"],
              inLanguage: "zh-CN",
            },
            {
              "@type": "WebApplication",
              "@id": `${url}#app`,
              name: siteName,
              url,
              description: homeDescription,
              applicationCategory: "BusinessApplication",
              operatingSystem: "Web",
              inLanguage: "zh-CN",
              isAccessibleForFree: true,
              offers: { "@type": "Offer", price: 0, priceCurrency: "CNY" },
              isPartOf: { "@id": `${url}#website` },
            },
            {
              "@type": "FAQPage",
              "@id": `${url}#faq`,
              isPartOf: { "@id": `${url}#website` },
              mainEntity: resumeQuestions.map(({ question, answer }) => ({
                "@type": "Question",
                name: question,
                acceptedAnswer: { "@type": "Answer", text: answer },
              })),
            },
          ],
        }}
      />
      <section
        aria-labelledby="home-title"
        className="grid items-center gap-7 md:grid-cols-[.85fr_1.15fr] md:gap-10 md:pb-2"
      >
        <div className="min-w-0 py-2 md:py-10">
          <h1
            id="home-title"
            className="text-[clamp(2.6rem,5.35vw,5rem)] leading-[1.12] font-semibold tracking-[-.05em]"
          >
            免费制作
            <br />
            求职简历
          </h1>
          <p className="text-muted-foreground mt-5 max-w-[27em] text-base leading-7 md:text-lg md:leading-8">
            从极简模板开始，或导入已有的简历。边写边预览，免费下载 PDF、Word 和 PNG。
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Button asChild size="lg">
              <Link href="#templates">
                挑选免费模板
                <ArrowDown data-icon="inline-end" />
              </Link>
            </Button>
            <ResumeImportDialog disabled={false} prominent />
            <ContinueDraft />
          </div>
        </div>
        <Link
          href={`/templates/${classic.id}`}
          aria-label="查看经典单栏的完整纸样"
          className="specimen-board focus-visible:ring-ring relative isolate block aspect-[1.75] overflow-hidden rounded-lg border focus-visible:ring-2 md:aspect-[1.55]"
        >
          <span className="absolute inset-x-4 top-3 flex items-center justify-between text-xs font-medium text-neutral-600 md:inset-x-6 md:top-4">
            <span>{classic.name} · A4 纸样</span>
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </span>
          <span
            aria-hidden="true"
            className="absolute top-[20%] left-[24%] h-full w-[71%] rotate-[6deg] border border-neutral-300 bg-neutral-100 shadow-sm"
          />
          <span className="absolute top-[20%] left-[10%] w-[77%] -rotate-[5deg] overflow-hidden border border-neutral-300 bg-white shadow-lg">
            <TemplateSample preset={classic} priority />
          </span>
        </Link>
      </section>
      <TemplateGallery />
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="grid gap-6 border-t py-8 md:grid-cols-[1fr_2fr] md:gap-12 md:py-12"
      >
        <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">
          常见问题
        </h2>
        <dl className="divide-y">
          {resumeQuestions.map(({ question, answer }) => (
            <div key={question} className="pb-5 not-first:pt-5">
              <dt className="font-medium">{question}</dt>
              <dd className="text-muted-foreground mt-2 text-sm leading-7">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </BasicLayout>
  );
}
