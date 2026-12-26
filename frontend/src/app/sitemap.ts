import type { MetadataRoute } from "next";
import { guides } from "@/lib/site/guides";
import { getSite } from "@/lib/site/metadata";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { origin } = await getSite();
  return [
    "/",
    ...guides.map(({ slug }) => `/guides/${slug}`),
    ...RESUME_TEMPLATE_PRESETS.map(({ id }) => `/templates/${id}`),
  ].map((path) => ({
    url: new URL(path, origin).href,
  }));
}
