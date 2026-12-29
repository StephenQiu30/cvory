"use client";

import { workFields } from "@/lib/contract/contract";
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
  PenLine,
  Phone,
  Tag,
  VenusAndMars,
  type LucideIcon,
} from "lucide-react";
import { ResumeRichText } from "./resume-rich-text";
import { ResumePortrait } from "./resume-portrait";
import type { CSSProperties, KeyboardEvent, MouseEvent } from "react";
import type { PreviewSelection } from "@/lib/storage/authoring";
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

export interface PaperHit {
  element: HTMLElement;
  direct: boolean;
  lineOffset: number;
}

interface ResumePaperProps {
  readonly templateId: SupportedTemplateId;
  readonly content: ResumeContent;
  readonly interactive?: boolean;
  readonly excerpt?: boolean;
  readonly reading?: boolean;
  readonly linkProfiles?: boolean;
  readonly selection?: PreviewSelection;
  readonly onLocateSection?: (
    sectionId: string,
    itemId: string | undefined,
    field: string,
    hit: PaperHit
  ) => void;
}

export function ResumePaper({
  templateId,
  content,
  interactive = false,
  excerpt = false,
  reading = excerpt,
  linkProfiles = !interactive,
  onLocateSection,
  selection,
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
  const dateFirst = templateId === "timeline";
  const locationFirst = entryLayout === "location-first";
  const portraitRow = reading && !!header.avatarUrl && side !== "hidden";
  const Header = interactive ? "div" : "header";
  const clickableClass =
    interactive &&
    "cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current print:focus-visible:outline-none";
  // Extend the highlight past list markers without changing the text measure.
  const chapterClass = interactive
    ? cn(
        "group/chapter relative rounded-sm hover:bg-current/5 focus-visible:bg-current/5 has-focus-visible:bg-current/5 motion-safe:transition-colors print:bg-transparent! print:transition-none",
        templateId !== "index-letter" && "-mx-1.5 px-1.5"
      )
    : undefined;
  const editHint = interactive && !reading && (
    <PenLine
      aria-hidden="true"
      data-paper-edit=""
      className="absolute top-0 left-full size-5 cursor-pointer p-0.5 opacity-0 group-hover/chapter:opacity-100 group-focus-visible/chapter:opacity-100 group-has-focus-visible/chapter:opacity-100 motion-safe:transition-opacity print:hidden"
    />
  );
  function editTarget(
    sectionId: string,
    defaultField: "full_name" | "body" | "title",
    itemId?: string
  ) {
    if (!interactive) return {};
    const activate = (e: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
      const target = e.target instanceof Element ? e.target : null;
      const field = target?.closest<HTMLElement>("[data-field]");
      const body = target?.closest(".resume-richtext");
      const photo = target?.closest<HTMLElement>("[data-resume-portrait]");
      const keepItem = target?.closest(".paper-heading") && selection?.sectionId === sectionId;
      const element =
        field ??
        photo ??
        target?.closest<HTMLElement>(".resume-richtext p, .resume-richtext li, .paper-heading") ??
        e.currentTarget.querySelector<HTMLElement>("[data-field], .resume-richtext") ??
        e.currentTarget;
      onLocateSection?.(
        sectionId,
        keepItem ? selection.itemId : itemId,
        field?.dataset.field ?? (body ? "body" : photo ? "avatar_url" : defaultField),
        {
          element,
          direct: !!target?.closest("[data-paper-edit]"),
          lineOffset: "clientY" in e ? e.clientY - element.getBoundingClientRect().top : 0,
        }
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
      data-reading={reading || undefined}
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
      {(!excerpt || selection?.sectionId === "basics") && header.hasContent ? (
        <Header
          data-resume-section="basics"
          {...editTarget("basics", "full_name")}
          className={cn(
            "paper-header",
            portraitRow
              ? side === "left"
                ? "grid grid-cols-[auto_1fr] gap-2"
                : "grid grid-cols-[1fr_auto] gap-2"
              : side === "left" && "flex-row-reverse",
            chapterClass,
            clickableClass
          )}
        >
          {editHint}
          <div className={portraitRow ? "contents" : "min-w-0 flex-1"}>
            {header.name && <h2 data-field="full_name">{header.name}</h2>}
            {header.rows.map(
              (row, index) =>
                row.length > 0 && (
                  <p key={index} className="paper-contact col-span-full">
                    {row.map(({ kind, text, href, customId }, fieldIndex) => {
                      const Icon = fieldIcons[kind];
                      return (
                        <span
                          data-resume-field={kind}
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
                            <a href={href} className="min-w-0 underline underline-offset-2">
                              {text}
                            </a>
                          ) : (
                            <span
                              data-profile-link={href ? "" : undefined}
                              className={cn("min-w-0", href && "underline underline-offset-2")}
                            >
                              {text}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </p>
                )
            )}
          </div>

          {header.avatarUrl && (
            <ResumePortrait
              src={header.avatarUrl}
              layout={portrait}
              readingSide={portraitRow ? side : undefined}
            />
          )}
        </Header>
      ) : null}

      {content.sections.map((section) => {
        if (!section.visible || (excerpt && section.id !== selection?.sectionId)) {
          return null;
        }

        const textOnly = isRichTextOnlySection(section.type);
        const heading = (
          <div className="paper-heading">
            <h3>{section.title}</h3>
            {split && <span aria-hidden="true" className="h-px flex-1 bg-current" />}
            {editHint}
          </div>
        );
        if (textOnly) {
          if (!stripHtmlToText(section.rich_text_html)) return null;
          return (
            <section key={section.id} data-resume-section={section.id} className={chapterClass}>
              <div {...editTarget(section.id, "body")} className={cn(clickableClass)}>
                {heading}
                <ResumeRichText html={section.rich_text_html} links={linkProfiles} />
              </div>
            </section>
          );
        }

        const visibleItems = section.items.filter(
          (item) =>
            (!excerpt || !selection?.itemId || selection.itemId === item.id) &&
            (hasPrintableItemContent(item) ||
              (selection?.trial &&
                selection.itemId === item.id &&
                section.id === selection.sectionId))
        );
        if (!visibleItems.length) return null;
        const inline =
          entryLayout === "inline" ||
          (templateId === "classic-single" && section.type === "work") ||
          (templateId === "classic-single" &&
            style.spacing === "compact" &&
            section.type === "education");
        return (
          <section key={section.id} data-resume-section={section.id} className={chapterClass}>
            {/* Word reads the heading directly under the section. In the editor
                it shares the first entry's hit area, even at small A4 scales. */}
            {!interactive && heading}
            {visibleItems.map((sourceItem, index) => {
              const item =
                section.type === "work" ? { ...sourceItem, ...workFields(sourceItem) } : sourceItem;
              const hasRole = item.department?.trim() || item.subtitle.trim();
              const start = item.start_month.trim();
              const end = item.is_current ? "至今" : item.end_month.trim();
              const dateRange =
                start || end ? (
                  <span className="paper-date">
                    {start && <span data-field="start_month">{start}</span>}
                    {start && end && " – "}
                    {end && (
                      <span data-field={item.is_current ? "is_current" : "end_month"}>{end}</span>
                    )}
                  </span>
                ) : null;
              return (
                <div
                  key={item.id}
                  data-resume-item={item.id || undefined}
                  {...editTarget(section.id, "title", item.id || undefined)}
                  className={cn("paper-entry", clickableClass)}
                >
                  {interactive && index === 0 && heading}
                  <div>
                    {(item.title.trim() ||
                      (!split && dateRange) ||
                      ((inline || locationFirst || split) && item.location.trim()) ||
                      (inline && hasRole)) && (
                      <div data-resume-item-heading className="paper-entry-heading">
                        {dateFirst && dateRange}
                        <div className="min-w-0">
                          {item.title.trim() && (
                            <strong data-field="title">{item.title.trim()}</strong>
                          )}
                          {inline && <EntryDetails item={item} />}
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
                          : !dateFirst && dateRange}
                      </div>
                    )}
                    {split && (hasRole || dateRange) && (
                      <div data-resume-item-heading className="paper-entry-heading paper-meta">
                        <span>
                          <EntryRole item={item} />
                        </span>
                        {dateRange}
                      </div>
                    )}
                    {!split && !inline && (hasRole || (!locationFirst && item.location.trim())) && (
                      <p className="paper-meta">
                        {locationFirst ? (
                          <span>
                            <EntryRole item={item} />
                          </span>
                        ) : (
                          <EntryDetails item={item} />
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
                    {stripHtmlToText(item.content_html) && (
                      <ResumeRichText
                        html={item.content_html}
                        links={linkProfiles}
                        className="paper-description"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
    </article>
  );
}

function EntryRole({ item }: { item: ResumeSectionItem }) {
  return (
    <>
      {item.department?.trim() && (
        <span data-field="department" className="paper-role">
          {item.department.trim()}
        </span>
      )}
      {item.subtitle.trim() && (
        <span data-field="subtitle" className="paper-role">
          {item.subtitle.trim()}
        </span>
      )}
    </>
  );
}

function EntryDetails({ item }: { item: ResumeSectionItem }) {
  return (
    <>
      <EntryRole item={item} />
      {item.location.trim() && (
        <span data-field="location" className="paper-location">
          {item.location.trim()}
        </span>
      )}
    </>
  );
}
