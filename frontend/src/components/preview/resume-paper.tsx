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
  type ResumeSectionItem,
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
  const { portrait, theme, entryLayout, source } = getTemplatePreset(templateId);
  const side =
    content.basics.avatar_alignment === "template"
      ? portrait.side
      : content.basics.avatar_alignment;

  const fontStyle: CSSProperties = {
    fontFamily: style.font_family === "serif" ? serifFontFamily : sansFontFamily,
    fontSize: `${style.font_size_pt}pt`,
    lineHeight: style.line_height,
  };

  const connections = theme?.header.connections;
  const themeStyle = theme
    ? {
        "--name-scale":
          parseFloat(theme.font_size.name) /
          parseFloat("body" in theme.font_size ? theme.font_size.body : "11"),
        "--title-size": theme.font_size.section_titles,
        "--contact-size":
          parseFloat(theme.font_size.connections) /
          parseFloat("body" in theme.font_size ? theme.font_size.body : "11"),
        "--name-gap": theme.header.space_below_name,
        "--contact-gap": theme.header.connections.space_between_connections,
        ...(style.spacing === "standard"
          ? { "--entry-gap": theme.entry_gap, "--heading-gap": theme.section_titles.space_below }
          : {}),
      }
    : {};
  const split = entryLayout === "split";
  const inline = entryLayout === "inline";
  const locationFirst = entryLayout === "location-first";
  const clickableClass = interactive ? "paper-editable" : "";
  return (
    <article
      data-paper-style={templateId}
      data-section-title={theme?.section_titles.type}
      data-centered={(source && templateId !== "rendercv-ink") || undefined}
      data-spacing={style.spacing}
      style={
        {
          ...fontStyle,
          ...themeStyle,
          "--portrait-width": portrait.width + "px",
          "--ink": style.accent_color,
        } as CSSProperties
      }
      className="resume-paper"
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
          className={cn("paper-header", side === "left" && "flex-row-reverse", clickableClass)}
        >
          <div className="min-w-0 flex-1">
            {header.name && <h2>{header.name}</h2>}
            {header.rows.map(
              (row, index) =>
                row.length > 0 && (
                  <p key={index} className="paper-contact">
                    {row.map(({ kind, text, href }, fieldIndex) => {
                      const Icon = fieldIcons[kind];
                      return (
                        <span
                          data-resume-field={kind}
                          title={HEADER_FIELD_LABELS[kind]}
                          key={fieldIndex}
                          className="inline-flex max-w-full min-w-0 items-baseline gap-[0.3em]"
                        >
                          {connections && fieldIndex > 0 && (
                            <span className="paper-separator">{connections.separator}</span>
                          )}
                          {connections?.show_icons !== false && (
                            <Icon
                              role="img"
                              aria-label={
                                kind === "custom" || kind === "wechat"
                                  ? undefined
                                  : HEADER_FIELD_LABELS[kind]
                              }
                              aria-hidden={kind === "custom" || kind === "wechat" || undefined}
                              className="relative top-[0.13em] size-[1em] shrink-0"
                              strokeWidth={2.15}
                            />
                          )}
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
              className={clickableClass}
            >
              <div className="paper-heading">
                <h3>{section.title}</h3>
                {split && <span aria-hidden="true" className="h-px flex-1 bg-current" />}
              </div>
              <ResumeRichText html={section.rich_text_html} links={linkProfiles} />
            </section>
          );
        }

        const visibleItems = section.items.filter(hasPrintableItemContent);
        if (visibleItems.length === 0) {
          return null;
        }

        return (
          <section key={section.id}>
            <div className="paper-heading">
              <h3>{section.title}</h3>
              {split && <span aria-hidden="true" className="h-px flex-1 bg-current" />}
            </div>
            <div className="paper-entries">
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
                    className={cn("paper-entry", clickableClass)}
                  >
                    {(item.title.trim() ||
                      (!split && dateRange) ||
                      ((inline || locationFirst || split) && item.location.trim()) ||
                      (inline && item.subtitle.trim())) && (
                      <div data-resume-item-heading className="paper-entry-heading">
                        <div className="min-w-0">
                          {item.title.trim() && <strong>{item.title.trim()}</strong>}
                          {inline && <EntryDetails item={item} />}
                          {locationFirst && item.location.trim() && (
                            <span className="paper-location">{item.location.trim()}</span>
                          )}
                        </div>
                        {split
                          ? item.location.trim() && (
                              <span className="paper-location">{item.location.trim()}</span>
                            )
                          : dateRange && <span className="paper-date">{dateRange}</span>}
                      </div>
                    )}
                    {split && (item.subtitle.trim() || dateRange) && (
                      <div data-resume-item-heading className="paper-entry-heading paper-meta">
                        <span className="paper-role">{item.subtitle.trim()}</span>
                        {dateRange && <span className="paper-date">{dateRange}</span>}
                      </div>
                    )}
                    {!split &&
                      !inline &&
                      (item.subtitle.trim() || (!locationFirst && item.location.trim())) && (
                        <p className="paper-meta">
                          {locationFirst ? (
                            <span className="paper-role">{item.subtitle.trim()}</span>
                          ) : (
                            <EntryDetails item={item} />
                          )}
                        </p>
                      )}
                    {item.link.trim() && (
                      <p className="paper-link">
                        {linkProfiles && /^https?:\/\//i.test(item.link.trim()) ? (
                          <a href={item.link.trim()} rel="noopener noreferrer" target="_blank">
                            {item.link.trim()}
                          </a>
                        ) : (
                          item.link.trim()
                        )}
                      </p>
                    )}
                    {stripHtmlToText(item.content_html) ? (
                      <ResumeRichText
                        html={item.content_html}
                        links={linkProfiles}
                        className="paper-description"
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

function EntryDetails({ item }: { item: Pick<ResumeSectionItem, "subtitle" | "location"> }) {
  return (
    <>
      {item.subtitle.trim() && <span className="paper-role">{item.subtitle.trim()}</span>}
      {item.location.trim() && <span className="paper-location">{item.location.trim()}</span>}
    </>
  );
}
