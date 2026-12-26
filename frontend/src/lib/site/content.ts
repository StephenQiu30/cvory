import { resumeImportHint } from "@/lib/storage/import-formats";

export const siteName = "简序 CVory";
export const homeTitle = "免费在线简历制作工具与极简简历模板 · " + siteName;
export const homeDescription =
  "简序 CVory 提供免费的中文简历模板。可以从空白模板开始，也可以导入已有简历，在线调整排版，预览并下载 PDF、Word 或 PNG。";

export const resumeQuestions = [
  {
    question: "制作和下载简历需要注册或付费吗？",
    answer: "免费，免注册。草稿保存在当前浏览器，登录并同步后可跨设备续写。",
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
