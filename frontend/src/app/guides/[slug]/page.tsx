import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { BasicLayout } from "@/components/layout/basic-layout";
import { PageHeader, SectionHeading } from "@/components/layout/headings";
import { StructuredData } from "@/components/layout/structured-data";
import { ResumeImportDialog } from "@/components/templates/resume-import-dialog";
import { Button } from "@/components/ui/button";
import { siteName } from "@/lib/site/content";
import { guides } from "@/lib/site/guides";
import { getSite, publicMetadata } from "@/lib/site/metadata";

type GuidePageProps = PageProps<"/guides/[slug]">;

function findGuide(slug: string) {
  const guide = guides.find((item) => item.slug === slug);
  if (!guide) notFound();
  return guide;
}

export async function generateMetadata({ params }: GuidePageProps) {
  const { slug, title, summary } = findGuide((await params).slug);
  return publicMetadata(`/guides/${slug}`, `${title} · ${siteName}`, summary);
}

export default async function GuidePage({ params }: GuidePageProps) {
  const { slug, title, summary, sections, example } = findGuide((await params).slug);
  const { origin } = await getSite();
  const url = `${origin}/guides/${slug}`;
  return (
    <BasicLayout>
      <StructuredData
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: siteName, item: `${origin}/` },
            { "@type": "ListItem", position: 2, name: title, item: url },
          ],
        }}
      />
      <article className="mx-auto flex w-full max-w-2xl flex-col items-start gap-7 pb-8">
        <Button asChild size="sm" variant="ghost" className="max-[821px]:min-h-11">
          <Link href="/#guides">
            <ArrowLeft data-icon="inline-start" />
            简历制作指南
          </Link>
        </Button>
        <header className="grid gap-3">
          <PageHeader title={title} />
          <p className="text-muted-foreground leading-relaxed">{summary}</p>
        </header>
        {sections.map(({ title, text }, index) => (
          <section key={title} className="grid gap-2">
            <SectionHeading>
              {index + 1}. {title}
            </SectionHeading>
            <p className="leading-7">{text}</p>
          </section>
        ))}
        <p className="text-muted-foreground text-sm leading-relaxed">{example}</p>
        {slug === "import-resume" ? (
          <ResumeImportDialog />
        ) : (
          <Button asChild size="lg" className="max-[821px]:min-h-11">
            {slug === "graduate-resume" ? (
              <Link href="/?example=graduate#templates">
                看应届简历示例
                <ArrowRight data-icon="inline-end" />
              </Link>
            ) : (
              <Link href="/templates/compact-single">
                试用紧凑单栏
                <ArrowRight data-icon="inline-end" />
              </Link>
            )}
          </Button>
        )}
        <nav aria-label="相关指南" className="flex w-full flex-wrap justify-between gap-2">
          {guides
            .filter((guide) => guide.slug !== slug)
            .map((guide) => (
              <Button asChild key={guide.slug} variant="link" className="max-[821px]:min-h-11">
                <Link href={`/guides/${guide.slug}`}>
                  {guide.heading}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            ))}
        </nav>
      </article>
    </BasicLayout>
  );
}
