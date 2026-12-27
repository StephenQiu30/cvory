import { importPrivacy, resumeImportHint } from "@/lib/storage/import-formats";

export const siteName = "简序 CVory";
export const homeTitle = "在线简历制作与智能排版 · " + siteName;
export const homeDescription =
  "用简序 CVory 免费制作中文简历。拖入文字版 PDF、Word 或 Markdown，自动识别经历，实时预览 A4 排版，免注册下载 PDF、Word 或 PNG。";

export const resumeQuestions = [
  {
    question: "制作和下载简历需要注册或付费吗？",
    answer: "免费，免注册。草稿保存在当前浏览器，登录并同步后可跨设备续写。",
  },
  {
    question: "换一台设备还能继续编辑吗？",
    answer:
      "只保存在本机的草稿留在当前浏览器。确认稿件状态为「已同步到云端」后，在另一台设备登录同一账号，打开「我的简历」即可继续。",
  },
  {
    question: "能直接导入 PDF、Word 和 Markdown 吗？",
    answer: `${resumeImportHint}${importPrivacy}拖到首页或点「导入简历」即可。识别清楚的内容会打开为独立本机稿，归属不明的段落可先核对。`,
  },
  {
    question: "可以调整哪些排版细节？",
    answer:
      "可调字体、字号、行距、间距和主题色。桌面在预览上方调整，手机打开「排版」。超出一页时可选「试试排成一页」，确认后再应用。",
  },
  {
    question: "投递简历时应该下载哪种格式？",
    answer: "投递选 PDF，编辑选 Word，发图片选 PNG。多页图片会打包为 ZIP。",
  },
] as const;
