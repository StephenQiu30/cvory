import { resumeImportHint } from "@/lib/storage/import-formats";

export const siteName = "简序 CVory";
export const homeTitle = "免费在线制作简历，中文简历模板与 PDF 导出 · " + siteName;
export const homeDescription =
  "用简序 CVory 免费在线制作中文简历。导入 Word 或文字版 PDF，选择简历模板，实时预览 A4 排版，免注册下载 PDF、Word 或 PNG。";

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
    question: "已有的 Word 或 PDF 简历可以导入吗？",
    answer: `${resumeImportHint}PDF 在本机识别，支持提取常见单栏简历的经历、列表和头像。其他格式通过简序提取正文。导入后可修改内容和版式。`,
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
