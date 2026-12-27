import Link from "next/link";
import { ArrowUpRight, FileInput, GraduationCap, Scaling } from "lucide-react";
import { guides } from "@/lib/site/guides";
import { Item, ItemContent, ItemTitle } from "@/components/ui/item";
import { SectionHeading } from "@/components/layout/headings";
import { BasicLayout } from "@/components/layout/basic-layout";
import { StructuredData } from "@/components/layout/structured-data";
import { HomeTemplateChoice } from "@/components/templates/template-choice";
import { TemplateStudio } from "@/components/templates/template-studio";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { homeTitle, homeDescription, resumeQuestions, siteName } from "@/lib/site/content";
import { getSite, publicMetadata } from "@/lib/site/metadata";

const guideIcons = {
  "import-resume": FileInput,
  "graduate-resume": GraduationCap,
  "one-page-resume": Scaling,
};

export function generateMetadata() {
  return publicMetadata("/", homeTitle, homeDescription);
}

export default async function HomePage() {
  const { origin } = await getSite();
  const url = `${origin}/`;

  return (
    <HomeTemplateChoice>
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

        <div className="grid items-start gap-10 py-14 md:grid-cols-[2fr_3fr] md:gap-16 lg:py-20">
          <section id="guides" aria-labelledby="guides-heading" className="scroll-mt-20">
            <SectionHeading size="display" id="guides-heading" tabIndex={-1} className="w-fit">
              简历制作指南
            </SectionHeading>
            <div className="mt-3 grid justify-items-start gap-1">
              {guides.map(({ slug, heading }) => {
                const Icon = guideIcons[slug];
                return (
                  <Item key={slug} asChild>
                    <Link href={`/guides/${slug}`}>
                      <ItemContent className="gap-2">
                        <ItemTitle>
                          <Icon aria-hidden className="size-4" />
                          <h3>{heading}</h3>
                          <ArrowUpRight aria-hidden className="size-3.5" />
                        </ItemTitle>
                      </ItemContent>
                    </Link>
                  </Item>
                );
              })}
            </div>
          </section>

          <section
            id="faq"
            aria-labelledby="faq-heading"
            className="grid w-full scroll-mt-20 gap-3"
          >
            <SectionHeading size="display" id="faq-heading" tabIndex={-1} className="h-fit w-fit">
              常见问题
            </SectionHeading>
            <Accordion type="single" collapsible>
              {resumeQuestions.map(({ question, answer }) => (
                <AccordionItem key={question} value={question}>
                  <AccordionTrigger className="min-h-12 items-center">{question}</AccordionTrigger>
                  <AccordionContent forceMount className="in-data-closed:hidden">
                    {answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        </div>
      </BasicLayout>
    </HomeTemplateChoice>
  );
}
