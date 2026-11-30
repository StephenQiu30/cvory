import type { MetadataRoute } from "next";
import { getSite } from "@/lib/site/metadata";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { origin } = await getSite();
  return ["/", ...RESUME_TEMPLATE_PRESETS.map(({ id }) => `/templates/${id}`)].map((path) => ({
    url: new URL(path, origin).href,
  }));
}
