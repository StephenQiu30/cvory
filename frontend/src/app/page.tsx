import { BasicLayout } from "@/components/layout/basic-layout";
import { StructuredData } from "@/components/layout/structured-data";
import { TemplateStudio } from "@/components/templates/template-studio";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { homeTitle, homeDescription, resumeQuestions, siteName } from "@/lib/site/content";
import { getSite, publicMetadata } from "@/lib/site/metadata";

export function generateMetadata() {
  return publicMetadata("/", homeTitle, homeDescription);
}

export default async function HomePage() {
  const { origin } = await getSite();
  const url = `${origin}/`;

  return (
    <BasicLayout currentPage="/" flush>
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

      <TemplateStudio />

      <section
        id="faq"
        tabIndex={-1}
        aria-labelledby="faq-heading"
        className="grid w-full scroll-mt-20 gap-8 py-20 min-[821px]:grid-cols-[1fr_2fr] min-[821px]:gap-12 min-[821px]:py-32"
      >
        <h2
          id="faq-heading"
          className="text-3xl tracking-tight min-[821px]:text-[clamp(2.5rem,3.6vw,3.5rem)]"
        >
          常见问题
        </h2>
        <Accordion type="single" collapsible>
          {resumeQuestions.map(({ question, answer }) => (
            <AccordionItem key={question} value={question}>
              <AccordionTrigger className="min-h-14 items-center">{question}</AccordionTrigger>
              <AccordionContent>{answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </BasicLayout>
  );
}
