import type { Metadata } from "next";
import { headers } from "next/headers";
import { cache } from "react";
import { siteName } from "./content";

const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

export const getSite = cache(async () => {
  const host = (await headers()).get("host") ?? "";
  const configured = process.env.SITE_URL?.trim();
  if (configured) {
    const url = new URL(configured);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      throw new Error("SITE_URL 必须是完整的 HTTP(S) 站点根地址");
    }
    return { origin: url.origin, index: url.protocol === "https:" && !loopback.test(url.host) };
  }
  // Only reflect a loopback host and a valid TCP port in local preview links.
  const match = loopback.test(host) && URL.canParse(`http://${host}`);
  return {
    origin: match ? new URL(`http://${host}`).origin : "http://localhost:3000",
    index: false,
  };
});

export async function publicMetadata(
  path: string,
  title: string,
  description: string
): Promise<Metadata> {
  const { origin, index } = await getSite();
  const url = new URL(path, origin).href;
  const image = {
    url: new URL("/brand/share.png", origin).href,
    width: 1200,
    height: 630,
    alt: "简序 CVory 免费在线简历制作与中文模板纸样",
  };
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index, follow: true },
    openGraph: {
      type: "website",
      locale: "zh_CN",
      siteName,
      title,
      description,
      url,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
