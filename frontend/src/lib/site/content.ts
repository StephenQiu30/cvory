import { resumeImportHint } from "@/lib/storage/import-formats";

export const siteName = "简序 CVory";
export const homeTitle = "免费在线简历制作工具与极简简历模板 · " + siteName;
export const homeDescription =
  "简序 CVory 提供免费的中文简历模板。可以从空白模板开始，也可以导入已有简历，在线调整排版，预览并下载 PDF、Word 或 PNG。";

export const resumeQuestions = [
  {
    question: "制作和下载简历需要注册或付费吗？",
    answer:
      "选模板、编辑和下载都免费。游客的草稿保存在当前浏览器中，下次用同一浏览器打开「我的简历」即可续写。跨设备续写时，可登录并将稿件保存到账号。",
  },
  {
    question: "已有的 Word 或 PDF 简历可以导入吗？",
    answer: `可以。${resumeImportHint}导入会提取正文并新建一份草稿，原文件的版式和图片需要在编辑器里重新设置。`,
  },
  {
    question: "可以调整哪些排版细节？",
    answer:
      "字体、字号、行距和主题色都能调整。桌面端在纸面上方直接修改，手机端打开「排版」面板。头像可在基本信息中添加或移除，空出的区域会留给正文。",
  },
  {
    question: "投递简历时应该下载哪种格式？",
    answer:
      "需要保留版式时选 PDF，需要对方继续编辑时选 Word（.docx）。PNG 适合图片预览，每页输出一张图，多页简历会打包为 ZIP。",
  },
] as const;
