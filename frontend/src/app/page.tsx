import Link from "next/link";
import { ArrowUpRight, FileInput, GraduationCap, Scaling } from "lucide-react";
import { guides } from "@/lib/site/guides";
import {
  Item,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemMedia,
  ItemActions,
} from "@/components/ui/item";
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

        <div
          data-home-step=""
          className="grid min-h-[calc(100svh-7.5rem)] content-center items-start gap-12 py-16 sm:min-h-[calc(100svh-9rem)] md:grid-cols-[2fr_3fr] md:gap-16 lg:gap-24"
        >
          <section id="guides" aria-labelledby="guides-heading" className="scroll-mt-20">
            <SectionHeading size="display" id="guides-heading" tabIndex={-1}>
              简历制作指南
            </SectionHeading>
            <div className="mt-5 grid gap-1">
              {guides.map(({ slug, heading, title }) => {
                const Icon = guideIcons[slug];
                return (
                  <Item key={slug} asChild>
                    <Link href={`/guides/${slug}`}>
                      <ItemMedia variant="icon">
                        <Icon aria-hidden />
                      </ItemMedia>
                      <ItemContent>
                        <ItemTitle>
                          <h3>{heading}</h3>
                        </ItemTitle>
                        <ItemDescription>{title}</ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <ItemMedia variant="icon">
                          <ArrowUpRight aria-hidden />
                        </ItemMedia>
                      </ItemActions>
                    </Link>
                  </Item>
                );
              })}
            </div>
          </section>

          <section
            id="faq"
            aria-labelledby="faq-heading"
            className="grid w-full scroll-mt-20 gap-5"
          >
            <SectionHeading size="display" id="faq-heading" tabIndex={-1}>
              常见问题
            </SectionHeading>
            <Accordion type="single" collapsible>
              {resumeQuestions.map(({ question, answer }) => (
                <AccordionItem key={question} value={question}>
                  <AccordionTrigger>{question}</AccordionTrigger>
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
