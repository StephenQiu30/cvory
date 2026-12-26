import { homeDescription, resumeQuestions, siteName } from "@/lib/site/content";
import { guides } from "@/lib/site/guides";
import { getSite } from "@/lib/site/metadata";
import { RESUME_TEMPLATE_PRESETS } from "@/lib/templates/presets";

export async function GET() {
  const { origin } = await getSite();
  const lines = [
    `# ${siteName}`,
    "",
    `> ${homeDescription}`,
    "",
    `[产品首页](${origin}/)`,
    "",
    "## 免费简历模板",
    "",
    ...RESUME_TEMPLATE_PRESETS.map(
      (p) => `- [${p.name}](${origin}/templates/${p.id})：${p.scenario}。${p.tagline}。`
    ),
    "",
    "## 简历制作指南",
    "",
    ...guides.map(
      ({ slug, title, summary }) => `- [${title}](${origin}/guides/${slug}) ${summary}`
    ),
    "",
    "## 使用说明",
    "",
    ...resumeQuestions.flatMap(({ question, answer }) => [`### ${question}`, "", answer, ""]),
  ];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
