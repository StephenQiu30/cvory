import { BasicLayout } from "@/components/layout/basic-layout";
import { StructuredData } from "@/components/layout/structured-data";
import { TemplateStudio } from "@/components/templates/template-studio";

import { homeTitle, homeDescription, resumeQuestions, siteName } from "@/lib/site/content";
import { getSite, publicMetadata } from "@/lib/site/metadata";

export function generateMetadata() {
  return publicMetadata("/", homeTitle, homeDescription);
}

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { origin } = await getSite();
  const url = `${origin}/`;

  return (
    <BasicLayout currentPage="/" fullBleed muted>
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

      <TemplateStudio
        initialExample={(await searchParams).example === "graduate" ? "graduate" : "career"}
      />

      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-[1fr_2fr] md:gap-12 md:pb-20"
      >
        <div>
          <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">
            常见问题
          </h2>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            关于免费使用、文档导入与导出格式的说明。
          </p>
        </div>
        <dl className="divide-y border-t border-b">
          {resumeQuestions.map(({ question, answer }) => (
            <div key={question} className="py-5">
              <dt className="font-medium">{question}</dt>
              <dd className="text-muted-foreground mt-2 text-sm leading-7">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </BasicLayout>
  );
}
