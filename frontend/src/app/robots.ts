import type { MetadataRoute } from "next";
import { getSite } from "@/lib/site/metadata";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { origin } = await getSite();
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${origin}/sitemap.xml` };
}
