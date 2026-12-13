"use client";

import {
  BadgeCheck,
  BriefcaseBusiness,
  CalendarDays,
  Wallet,
  GitFork,
  Globe,
  GraduationCap,
  History,
  Mail,
  MapPin,
  MapPinned,
  MessageCircle,
  Phone,
  Tag,
  VenusAndMars,
  type LucideIcon,
} from "lucide-react";
import { ResumeRichText } from "./resume-rich-text";
import { ResumePortrait } from "./resume-portrait";
import type { CSSProperties } from "react";
import {
  getBasicHeader,
  HEADER_FIELD_LABELS,
  hasPrintableItemContent,
  isRichTextOnlySection,
  stripHtmlToText,
  type HeaderField,
  type ResumeContent,
  type SupportedTemplateId,
} from "@/lib/contract/contract";
import { getTemplatePreset, resolveEffectiveStyle } from "@/lib/templates/presets";
import { cn } from "@/lib/utils";

const fieldIcons = {
  phone: Phone,
  email: Mail,
  gender: VenusAndMars,
  age: CalendarDays,
  degree: GraduationCap,
  work_years: History,
  github: GitFork,
  wechat: MessageCircle,
  website: Globe,
  location: MapPin,
  custom: Tag,
  job_status: BadgeCheck,
  target_role: BriefcaseBusiness,
  expected_city: MapPinned,
  expected_salary: Wallet,
} satisfies Record<HeaderField["kind"], LucideIcon>;

const sansFontFamily =
  '"Noto Sans CJK SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", sans-serif';
const serifFontFamily =
  '"Noto Serif CJK SC", "Noto Serif SC", "Songti SC", SimSun, "STSong", Georgia, serif';

interface ResumePaperProps {
  readonly templateId: SupportedTemplateId;
  readonly content: ResumeContent;
  readonly interactive?: boolean;
  readonly linkProfiles?: boolean;
  readonly onLocateSection?: (sectionId: string, itemId?: string) => void;
}

function formatDateRange(start: string, end: string, isCurrent: boolean): string {
  const s = start.trim();
  const e = isCurrent ? "至今" : end.trim();
  if (!s && !e) {
    return "";
  }
  if (s && e) {
    return `${s} – ${e}`;
  }
  return s || e;
}

export function ResumePaper({
  templateId,
  content,
  interactive = false,
  linkProfiles = !interactive,
  onLocateSection,
}: ResumePaperProps) {
  const style = resolveEffectiveStyle(templateId, content.style_overrides);
  const header = getBasicHeader(content.basics);
  const portrait = getTemplatePreset(templateId).portrait;
  const side =
    content.basics.avatar_alignment === "template"
      ? portrait.side
      : content.basics.avatar_alignment;

  const paddingClass =
    style.spacing === "compact"
      ? "px-7 py-6"
      : style.spacing === "relaxed"
        ? "px-11 py-10"
        : "px-9 py-8";

  const sectionGapClass =
    style.spacing === "compact"
      ? "space-y-3"
      : style.spacing === "relaxed"
        ? "space-y-6"
        : "space-y-4";

  const itemGapClass =
    style.spacing === "compact"
      ? "space-y-2"
      : style.spacing === "relaxed"
        ? "space-y-4"
        : "space-y-3";

  const fontStyle: CSSProperties = {
    fontFamily: style.font_family === "serif" ? serifFontFamily : sansFontFamily,
    fontSize: `${style.font_size_pt}pt`,
    lineHeight: style.line_height,
  };

  const headingFontStyle: CSSProperties = {
    color: style.accent_color,
    fontFamily: sansFontFamily,
  };

  const clickableClass = interactive
    ? "cursor-pointer rounded-sm transition-colors hover:bg-muted/50 focus-visible:outline-ring focus-visible:outline-2"
    : "";

  const isCompactTemplate = templateId === "compact-single";
  const isLetterTemplate = templateId === "chinese-letter";

  return (
    <article
      style={fontStyle}
      className={cn(
        "w-full bg-white [overflow-wrap:anywhere] text-neutral-900",
        paddingClass,
        sectionGapClass
      )}
    >
      {header.hasContent ? (
        <header
          role={interactive ? "button" : undefined}
          tabIndex={interactive ? 0 : undefined}
          onClick={() => onLocateSection?.("basics")}
          onKeyDown={(e) => {
            if (interactive && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              onLocateSection?.("basics");
            }
          }}
          className={cn(
            "flex items-start justify-between gap-4 pb-3",
            side === "left" && "flex-row-reverse",
            isCompactTemplate && "border-b border-neutral-200 pb-2.5",
            isLetterTemplate && "pb-4",
            clickableClass
          )}
        >
          <div className="min-w-0 flex-1 space-y-1">
            {header.name && (
              <h2 className="text-[1.65em] font-semibold tracking-tight" style={headingFontStyle}>
                {header.name}
              </h2>
            )}
            {header.rows.map(
              (row, index) =>
                row.length > 0 && (
                  <p
                    key={index}
                    className={cn(
                      "flex flex-wrap gap-x-3 gap-y-0.5",
                      index === 0
                        ? "text-[0.9em] text-neutral-700"
                        : "text-[0.88em] text-neutral-600"
                    )}
                  >
                    {row.map(({ kind, text, href }, fieldIndex) => {
                      const Icon = fieldIcons[kind];
                      return (
                        <span
                          data-resume-field={kind}
                          title={HEADER_FIELD_LABELS[kind]}
                          key={fieldIndex}
                          className="inline-flex max-w-full min-w-0 items-baseline gap-[0.3em]"
                        >
                          <Icon
                            role="img"
                            aria-label={
                              kind === "custom" || kind === "wechat"
                                ? undefined
                                : HEADER_FIELD_LABELS[kind]
                            }
                            aria-hidden={kind === "custom" || kind === "wechat" || undefined}
                            className="relative top-[0.12em] size-[1em] shrink-0"
                          />
                          {linkProfiles && href ? (
                            <a
                              href={href}
                              className="min-w-0 break-all underline underline-offset-2"
                            >
                              {text}
                            </a>
                          ) : (
                            <span className="min-w-0">{text}</span>
                          )}
                        </span>
                      );
                    })}
                  </p>
                )
            )}
          </div>

          {header.avatarUrl ? <ResumePortrait src={header.avatarUrl} layout={portrait} /> : null}
        </header>
      ) : null}

      {content.sections.map((section) => {
        if (!section.visible) {
          return null;
        }

        if (isRichTextOnlySection(section.type)) {
          if (!stripHtmlToText(section.rich_text_html)) {
            return null;
          }
          return (
            <section
              key={section.id}
              role={interactive ? "button" : undefined}
              tabIndex={interactive ? 0 : undefined}
              onClick={() => onLocateSection?.(section.id)}
              onKeyDown={(e) => {
                if (interactive && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onLocateSection?.(section.id);
                }
              }}
              className={cn("break-inside-avoid space-y-2 py-0.5", clickableClass)}
            >
              <SectionHeading
                title={section.title}
                accentColor={style.accent_color}
                compact={isCompactTemplate}
                letter={isLetterTemplate}
              />
              <ResumeRichText html={section.rich_text_html} links={linkProfiles} />
            </section>
          );
        }

        const visibleItems = section.items.filter(hasPrintableItemContent);
        if (visibleItems.length === 0) {
          return null;
        }

        return (
          <section key={section.id} className="space-y-2">
            <SectionHeading
              title={section.title}
              accentColor={style.accent_color}
              compact={isCompactTemplate}
              letter={isLetterTemplate}
            />
            <div className={itemGapClass}>
              {visibleItems.map((item) => {
                const dateRange = formatDateRange(
                  item.start_month,
                  item.end_month,
                  item.is_current
                );
                return (
                  <div
                    key={item.id}
                    data-resume-item={item.id}
                    role={interactive ? "button" : undefined}
                    tabIndex={interactive ? 0 : undefined}
                    onClick={() => onLocateSection?.(section.id, item.id)}
                    onKeyDown={(e) => {
                      if (interactive && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        onLocateSection?.(section.id, item.id);
                      }
                    }}
                    className={cn("break-inside-avoid py-0.5", clickableClass)}
                  >
                    <div
                      data-resume-item-heading
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
                    >
                      <div className="font-medium text-neutral-900">
                        <span>{item.title.trim()}</span>
                        {item.subtitle.trim() ? (
                          <span className="ml-2 font-normal text-neutral-600">
                            {item.subtitle.trim()}
                          </span>
                        ) : null}
                        {item.location.trim() ? (
                          <span className="ml-2 text-[0.88em] font-normal text-neutral-500">
                            {item.location.trim()}
                          </span>
                        ) : null}
                      </div>
                      {dateRange ? (
                        <span className="ml-auto shrink-0 text-[0.88em] whitespace-nowrap text-neutral-500 tabular-nums">
                          {dateRange}
                        </span>
                      ) : null}
                    </div>
                    {item.link.trim() ? (
                      <p className="text-[0.86em] text-neutral-500 underline">{item.link.trim()}</p>
                    ) : null}
                    {stripHtmlToText(item.content_html) ? (
                      <ResumeRichText
                        html={item.content_html}
                        links={linkProfiles}
                        className="mt-1"
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </article>
  );
}

function SectionHeading({
  title,
  accentColor,
  compact,
  letter,
}: {
  readonly title: string;
  readonly accentColor: string;
  readonly compact: boolean;
  readonly letter: boolean;
}) {
  return (
    <div
      className={cn(
        "flex break-after-avoid items-center gap-2",
        compact && "border-b border-neutral-200 pb-1"
      )}
    >
      <h3
        className={cn(
          "font-semibold tracking-wide",
          compact ? "text-[0.95em]" : letter ? "text-[1.08em]" : "text-[1.02em]"
        )}
        style={{
          color: accentColor,
          fontFamily: sansFontFamily,
        }}
      >
        {title}
      </h3>
      {letter ? (
        <span
          className="h-px flex-1 opacity-25"
          style={{ backgroundColor: accentColor }}
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}
