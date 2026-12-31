import { Heading, Text } from "@/components/ui/typeset";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { WordmarkLight } from "@/components/shared/spotlight-card";
import styles from "./site-footer.module.css";
import { SiteBrand } from "./brand-mark";
import { CopyrightYear } from "./copyright-year";
import { SupportLinks } from "./site-navigation";

const profile = "https://github.com/StephenQiu30";
const repository = profile + "/cvory";
const projects = [
  ["Framefetch", "framefetch"],
  ["Ripplesight", "ripplesight"],
  ["Glowloom", "glowloom"],
] as const;

const column =
  "flex flex-col items-start text-sm [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:gap-1 [&_a]:text-muted-foreground [&_a]:transition-colors [&_a:hover]:text-foreground md:[&_a]:min-h-9 [&_h2]:mb-2 [&_h2]:font-medium";

export function SiteFooter({ className }: { className: string }) {
  return (
    <footer id="site-footer" data-slot="footer" className="bg-muted/30 border-t">
      <div className={cn(className, "pt-10 sm:pt-14")}>
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="col-span-full md:col-span-1">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight"
            >
              <SiteBrand /> CVory
            </Link>
            <Text muted size="sm" className="mt-3 leading-6">
              写好每段经历，
              <br className="hidden md:block" />
              排出一份清晰的简历。
            </Text>
          </div>
          <nav aria-label="制作帮助" className={column}>
            <Heading as="h2">制作帮助</Heading>
            <SupportLinks />
          </nav>
          <nav aria-label="开源社区" className={column}>
            <Heading as="h2">开源社区</Heading>
            <a href={repository}>GitHub</a>
            <a href={repository + "/issues"}>反馈问题</a>
            <a href={repository + "/blob/main/LICENSE"}>MIT 许可</a>
          </nav>
          <nav aria-label="友情链接" className={cn(column, "col-span-full md:col-span-1")}>
            <Heading as="h2">友情链接</Heading>
            <div className="flex w-full flex-wrap justify-between gap-x-3 md:flex-col">
              {projects.map(([name, slug]) => (
                <a key={slug} href={profile + "/" + slug} className="group w-fit">
                  {name}
                  <ArrowUpRight
                    aria-hidden
                    className="size-3.5 opacity-50 group-hover:opacity-100"
                  />
                </a>
              ))}
            </div>
          </nav>
        </div>
        <div className="text-muted-foreground mt-6 flex flex-wrap items-center justify-between gap-x-3 border-t py-4 text-xs">
          <Text as="span">
            © <CopyrightYear /> 简序 CVory
          </Text>
          <a
            className="hover:text-foreground inline-flex min-h-11 flex-wrap items-center gap-x-2"
            href={profile}
          >
            <Text as="span" medium className="text-foreground">
              Stephen Qiu
            </Text>{" "}
            @StephenQiu30
          </a>
        </div>
        <div aria-hidden="true" className={styles.wordmark}>
          <svg width="0" height="0" className="absolute">
            <defs>
              <clipPath id="cvory-letters" clipPathUnits="objectBoundingBox">
                <text
                  transform="scale(0.001 0.00625)"
                  x="-8"
                  y="176"
                  textLength="1000"
                  lengthAdjust="spacingAndGlyphs"
                  fontSize="232"
                  fontWeight="800"
                  letterSpacing="-5"
                >
                  CVory
                </text>
              </clipPath>
            </defs>
          </svg>
          <div className={styles.light}>
            <WordmarkLight />
          </div>
        </div>
      </div>
    </footer>
  );
}
