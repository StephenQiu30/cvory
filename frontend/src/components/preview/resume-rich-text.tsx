import { useMemo, createElement, type ReactNode, type CSSProperties } from "react";
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import { cn } from "@/lib/utils";

type Child = DefaultTreeAdapterTypes.ChildNode;
const tags = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ol",
  "ul",
  "li",
  "a",
  "mark",
  "span",
  "div",
  "sub",
  "sup",
  "code",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "hr",
]);
const isColor = (value: string) =>
  /^(#[\da-f]{3,8}|rgba?\([\d.,%\s]+\)|hsla?\([\d.,%\s]+\)|[a-z]+)$/i.test(value);

function renderNode(node: Child, index: number, links: boolean): ReactNode {
  if ("value" in node && node.nodeName === "#text") return node.value;
  if (!("tagName" in node) || ["style", "script", "template", "iframe"].includes(node.tagName))
    return null;
  const children = node.childNodes.map((child, i) => renderNode(child, i, links));
  const tag = node.tagName;
  if (!tags.has(tag)) return children;
  const attr = (name: string) => node.attrs.find((a) => a.name === name)?.value;
  if (tag === "br" || tag === "hr") return createElement(tag, { key: index });
  const style: CSSProperties = {};
  for (const rule of (attr("style") ?? "").split(";")) {
    const [prop, raw] = rule.split(":");
    const val = raw?.trim();
    if (!val || !isColor(val)) continue;
    if (prop.trim() === "color") style.color = val;
    if (prop.trim() === "background-color") style.backgroundColor = val;
  }
  if (tag === "a") {
    const href = attr("href") ?? "";
    if (!links || !/^(https?:\/\/|mailto:|tel:)/i.test(href))
      return (
        <span key={index} className="underline">
          {children}
        </span>
      );
    return (
      <a key={index} href={href} target="_blank" rel="noopener noreferrer nofollow" style={style}>
        {children}
      </a>
    );
  }
  return createElement(
    tag,
    {
      key: index,
      style,
      ...(tag === "ol" && attr("start") ? { start: Number(attr("start")) } : {}),
    },
    children
  );
}

export function ResumeRichText({
  html,
  links,
  className,
}: {
  html: string;
  links: boolean;
  className?: string;
}) {
  const content = useMemo(
    () => parseFragment(html).childNodes.map((node, i) => renderNode(node, i, links)),
    [html, links]
  );
  return (
    <div
      className={cn(
        "resume-richtext text-neutral-700 [&_a]:underline [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-4 [&_p]:my-0.5 [&_ul]:list-disc [&_ul]:pl-4",
        className
      )}
    >
      {content}
    </div>
  );
}
