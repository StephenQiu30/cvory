import Link from "next/link";
import { DownloadIcon, LayoutTemplateIcon, SlidersHorizontalIcon } from "lucide-react";
import { BasicLayout } from "@/components/layout/basic-layout";
import { StructuredData } from "@/components/layout/structured-data";
import { TemplateStudio } from "@/components/templates/template-studio";
import { UseTemplateButton } from "@/components/templates/use-template-button";
import { Button } from "@/components/ui/button";
import { homeTitle, homeDescription, resumeQuestions, siteName } from "@/lib/site/content";
import { getSite, publicMetadata } from "@/lib/site/metadata";

const capabilities = [
  {
    icon: LayoutTemplateIcon,
    step: "01",
    title: "双模编写，实时成稿",
    description:
      "表单结构化录入与 Markdown 速写自由切换，右侧 A4 纸面同步呈现，内置 STAR 写作例句参考。",
  },
  {
    icon: SlidersHorizontalIcon,
    step: "02",
    title: "智能一页与精准排版",
    description:
      "字体、字号、行距、页边距与主题色随手可调；内容超出一页时支持智能收紧间距，保持版面平衡。",
  },
  {
    icon: DownloadIcon,
    step: "03",
    title: "无水印交付与跨端续写",
    description:
      "本机草稿自动保存，免费导出 A4 PDF、可编辑 Word 与逐页 PNG；邮箱验证登录即可云端同步与只读分享。",
  },
] as const;

export function generateMetadata() {
  return publicMetadata("/", homeTitle, homeDescription);
}

export default async function HomePage() {
  const { origin } = await getSite();
  const url = `${origin}/`;

  return (
    <BasicLayout currentPage="/" fullBleed>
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
        aria-labelledby="capabilities-heading"
        className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 md:py-20"
      >
        <div className="max-w-2xl">
          <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            工作流与排版
          </p>
          <h2
            id="capabilities-heading"
            className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            从草稿到投递，一套纸面直出
          </h2>
        </div>

        <div className="mt-10 grid divide-y border-t border-b md:grid-cols-3 md:divide-x md:divide-y-0">
          {capabilities.map(({ icon: Icon, step, title, description }) => (
            <div key={step} className="flex flex-col gap-3 py-6 md:p-8 md:first:pl-0 md:last:pr-0">
              <div className="text-muted-foreground flex items-center justify-between text-xs font-medium tabular-nums">
                <Icon className="text-foreground size-4" aria-hidden />
                <span>{step}</span>
              </div>
              <h3 className="text-base font-semibold tracking-tight">{title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="mx-auto grid w-full max-w-6xl gap-8 px-4 pb-14 sm:px-6 md:grid-cols-[1fr_2fr] md:gap-12 md:pb-20"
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

      <section className="bg-muted/30 w-full border-t bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:24px_24px]">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-5 px-4 py-14 text-center sm:px-6 md:py-20">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            现在就开始写你的下一份简历
          </h2>
          <p className="text-muted-foreground max-w-md text-sm leading-relaxed sm:text-base">
            免注册打开即写，所有模板与 PDF、Word、PNG 导出均免费提供。
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <UseTemplateButton templateId="classic-single" prominent label="立即新建简历" />
            <Button asChild size="lg" variant="outline">
              <Link href="/resumes">管理我的简历</Link>
            </Button>
          </div>
        </div>
      </section>
    </BasicLayout>
  );
}
