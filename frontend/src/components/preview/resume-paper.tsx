"use client";

import "@fontsource-variable/noto-sans-sc";
import "@fontsource-variable/noto-serif-sc";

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
import type { CSSProperties, KeyboardEvent, MouseEvent } from "react";
import { blankItem, entryLabels, type Selection } from "@/lib/storage/authoring";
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
  '"Noto Sans SC Variable", "Noto Sans CJK SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", sans-serif';
const serifFontFamily =
  '"Noto Serif SC Variable", "Noto Serif CJK SC", "Noto Serif SC", "Songti SC", SimSun, "STSong", Georgia, serif';

interface ResumePaperProps {
  readonly templateId: SupportedTemplateId;
  readonly content: ResumeContent;
  readonly interactive?: boolean;
  /** Editor only. Never write hints into the shared document or a public output. */
  readonly showPlaceholders?: boolean;
  readonly excerpt?: boolean;
  readonly linkProfiles?: boolean;
  readonly selection?: Selection;
  readonly onLocateSection?: (sectionId: string, itemId?: string, field?: string) => void;
}

export function ResumePaper({
  templateId,
  content,
  interactive = false,
  showPlaceholders = false,
  excerpt = false,
  linkProfiles = !interactive,
  onLocateSection,
  selection,
}: ResumePaperProps) {
  const style = resolveEffectiveStyle(templateId, content.style_overrides);
  const header = getBasicHeader(content.basics, showPlaceholders);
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
  const locationFirst = entryLayout === "location-first";
  const clickableClass = interactive ? "paper-editable" : "";
  function editTarget(sectionId: string, itemId?: string, defaultField?: string) {
    if (!interactive) return {};
    const activate = (e: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
      const target = e.target instanceof Element ? e.target : null;
      const field = target?.closest<HTMLElement>("[data-field]")?.dataset.field;
      const body = target?.closest(".resume-richtext");
      const photo = target?.closest("[data-resume-portrait]");
      onLocateSection?.(
        sectionId,
        itemId,
        field ?? (body ? "body" : photo ? "avatar_url" : defaultField)
      );
    };
    return {
      role: "button",
      tabIndex: 0,
      "data-selected":
        (selection?.sectionId === sectionId && selection.itemId === itemId) || undefined,
      onClick: activate,
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate(e);
        }
      },
    };
  }

  return (
    <article
      data-paper-style={templateId}
      data-excerpt={excerpt || undefined}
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
      {(!excerpt || selection?.sectionId === "basics") &&
      (header.hasContent || showPlaceholders) ? (
        <header
          data-resume-section="basics"
          data-paper-placeholder={!header.hasContent || undefined}
          aria-label={interactive && !header.name ? "填写姓名" : undefined}
          {...editTarget("basics", undefined, "full_name")}
          className={cn("paper-header", side === "left" && "flex-row-reverse", clickableClass)}
        >
          <div className="min-w-0 flex-1">
            {(header.name || showPlaceholders) && (
              <h2 data-paper-placeholder={!header.name || undefined} data-field="full_name">
                {header.name || "姓名"}
              </h2>
            )}
            {header.rows.map(
              (row, index) =>
                row.length > 0 && (
                  <p
                    key={index}
                    className="paper-contact"
                    data-paper-placeholder={!row.some((f) => f.text) || undefined}
                  >
                    {row.map(({ kind, text, href, customId }, fieldIndex) => {
                      const Icon = fieldIcons[kind];
                      return (
                        <span
                          data-resume-field={kind}
                          data-paper-placeholder={!text || undefined}
                          data-field={customId ? `custom-${customId}` : kind}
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
                            <span className="min-w-0">
                              {text ||
                                (customId &&
                                  content.basics.custom_fields.find((f) => f.id === customId)
                                    ?.label) ||
                                HEADER_FIELD_LABELS[kind]}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </p>
                )
            )}
          </div>

          {(header.avatarUrl || (showPlaceholders && side !== "hidden")) && (
            <ResumePortrait
              src={header.avatarUrl}
              layout={portrait}
              placeholder={showPlaceholders && !header.avatarUrl}
            />
          )}
        </header>
      ) : null}

      {content.sections.map((section) => {
        if (!section.visible || (excerpt && section.id !== selection?.sectionId)) {
          return null;
        }

        if (isRichTextOnlySection(section.type)) {
          const empty = !stripHtmlToText(section.rich_text_html);
          if (empty && !showPlaceholders) return null;
          return (
            <section
              key={section.id}
              data-resume-section={section.id}
              data-paper-placeholder={empty || undefined}
              aria-label={interactive && empty ? `编辑${section.title}正文` : undefined}
              {...editTarget(section.id, undefined, "body")}
              className={clickableClass}
            >
              <div className="paper-heading">
                <h3>{section.title}</h3>
                {split && <span aria-hidden="true" className="h-px flex-1 bg-current" />}
              </div>
              {empty ? (
                <p data-field="body" className="paper-hint">
                  点击填写{section.title}
                </p>
              ) : (
                <ResumeRichText html={section.rich_text_html} links={linkProfiles} />
              )}
            </section>
          );
        }

        const empty = !section.items.some(hasPrintableItemContent);
        if (empty && !showPlaceholders) return null;
        const inline =
          entryLayout === "inline" ||
          (templateId === "classic-single" &&
            style.spacing === "compact" &&
            section.type === "education");
        const names = entryLabels(section.type);
        const visibleItems = showPlaceholders
          ? section.items.length
            ? section.items
            : [blankItem("")]
          : section.items.filter(hasPrintableItemContent);

        return (
          <section
            key={section.id}
            data-resume-section={section.id}
            data-paper-placeholder={empty || undefined}
          >
            <div className="paper-heading">
              <h3>{section.title}</h3>
              {split && <span aria-hidden="true" className="h-px flex-1 bg-current" />}
            </div>
            <div className="paper-entries">
              {visibleItems.map((item) => {
                if (excerpt && selection?.itemId && selection.itemId !== item.id) return null;
                const blank = !hasPrintableItemContent(item);
                const hints =
                  showPlaceholders &&
                  (blank || (selection?.sectionId === section.id && selection.itemId === item.id));
                const start = item.start_month.trim();
                const end = item.is_current ? "至今" : item.end_month.trim();
                const dateRange =
                  start || end ? (
                    <>
                      {start && <span data-field="start_month">{start}</span>}
                      {start && end && " – "}
                      {end && (
                        <span data-field={item.is_current ? "is_current" : "end_month"}>{end}</span>
                      )}
                    </>
                  ) : hints ? (
                    <span data-field="start_month" data-paper-placeholder>
                      起止年月
                    </span>
                  ) : null;
                return (
                  <div
                    key={item.id}
                    data-resume-item={item.id || undefined}
                    data-paper-placeholder={blank || undefined}
                    aria-label={interactive && blank ? `编辑${section.title}条目` : undefined}
                    {...editTarget(section.id, item.id || undefined, "title")}
                    className={cn("paper-entry", clickableClass)}
                  >
                    {(hints ||
                      item.title.trim() ||
                      (!split && dateRange) ||
                      ((inline || locationFirst || split) && item.location.trim()) ||
                      (inline && item.subtitle.trim())) && (
                      <div data-resume-item-heading className="paper-entry-heading">
                        <div className="min-w-0">
                          {(hints || item.title.trim()) && (
                            <strong
                              data-field="title"
                              data-paper-placeholder={!item.title.trim() || undefined}
                            >
                              {item.title.trim() || names[0]}
                            </strong>
                          )}
                          {inline && (
                            <EntryDetails item={item} hint={hints ? names[1] : undefined} />
                          )}
                          {locationFirst && item.location.trim() && (
                            <span data-field="location" className="paper-location">
                              {item.location.trim()}
                            </span>
                          )}
                        </div>
                        {split
                          ? item.location.trim() && (
                              <span data-field="location" className="paper-location">
                                {item.location.trim()}
                              </span>
                            )
                          : dateRange && <span className="paper-date">{dateRange}</span>}
                      </div>
                    )}
                    {split && (item.subtitle.trim() || dateRange) && (
                      <div data-resume-item-heading className="paper-entry-heading paper-meta">
                        <span
                          data-field="subtitle"
                          data-paper-placeholder={(!item.subtitle.trim() && hints) || undefined}
                          className="paper-role"
                        >
                          {item.subtitle.trim() || (hints ? names[1] : null)}
                        </span>
                        {dateRange && <span className="paper-date">{dateRange}</span>}
                      </div>
                    )}
                    {!split &&
                      !inline &&
                      (hints ||
                        item.subtitle.trim() ||
                        (!locationFirst && item.location.trim())) && (
                        <p
                          className="paper-meta"
                          data-paper-placeholder={
                            (!item.subtitle.trim() && (locationFirst || !item.location.trim())) ||
                            undefined
                          }
                        >
                          {locationFirst ? (
                            <span data-field="subtitle" className="paper-role">
                              {item.subtitle.trim() || names[1]}
                            </span>
                          ) : (
                            <EntryDetails item={item} hint={hints ? names[1] : undefined} />
                          )}
                        </p>
                      )}
                    {item.link.trim() && (
                      <p data-field="link" className="paper-link">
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
                    ) : hints ? (
                      <p data-field="body" className="paper-description" data-paper-placeholder>
                        填写{names[2]}
                      </p>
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

function EntryDetails({
  item,
  hint,
}: {
  item: Pick<ResumeSectionItem, "subtitle" | "location">;
  hint?: string;
}) {
  return (
    <>
      {(hint || item.subtitle.trim()) && (
        <span
          data-field="subtitle"
          data-paper-placeholder={!item.subtitle.trim() || undefined}
          className="paper-role"
        >
          {item.subtitle.trim() || hint}
        </span>
      )}
      {item.location.trim() && (
        <span data-field="location" className="paper-location">
          {item.location.trim()}
        </span>
      )}
    </>
  );
}
