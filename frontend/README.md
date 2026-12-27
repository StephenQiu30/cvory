# 简序 CVory 前端

在本目录运行 `pnpm install`，然后运行 `pnpm dev --hostname 127.0.0.1 --port 4396`。打开 [本机首页](http://127.0.0.1:4396/)。首页可直接拖入一份文件，或点「导入简历」后粘贴正文、选择文件。下方的示例可以临时编辑、试排和下载。离开前点「保存副本并继续编辑」可保留修改。文字 PDF、Markdown、TXT 和粘贴内容在浏览器读取。Word 提取与成品下载需要启动 NestJS 后端，并将 `FRONTEND_ORIGIN`、`FRONTEND_INTERNAL_URL` 对应到前端实际地址。

## 导入与纸面

粘贴后可直接换模板，用「查看排版」放大。按 Ctrl 或 Command 加 Enter 等同于「开始编辑」。粘贴后未提交的输入停留在当前页。识别清楚时进入独立本机稿，遇到待归类的原文、缺页或已有输入后另选文件时先核对。「我的简历」与指南页始终先核对。关掉核对面板或读取失败都不会生成稿件。

文件最大 5 MiB，文字上限 10 万字。`read-import.ts` 按扩展名选择读取方式。`resume-import.ts` 和 `pdf-layout.ts` 将正文转换成与空白稿相同的内容结构。DOCX 优先使用服务返回的可选 `markdown` 保留加粗与链接，单张页首竖照使用可选的 `avatar_url`。纯文字 `text` 用于原文对照。

选择 PDF 时才加载随前端发布的 PDF.js 和同源 Worker。PDF 最多读取 200 页。`pdf-reader.ts` 读取文字、字体、结构标记、图形圆点和首页单一头像，`pdf-layout.ts` 还原单栏章节与排版设置。识别有疑问时先核对，不会自动转发文件。纯图片和加密 PDF 需要另选文字版。导入后仍走现有本机稿、主动同步和下载流程。

编辑器共用 `ResumePaper` 排版。新建空稿会保留所选版式和章节顺序，编辑器在纸外标明「版式示例」，可切回白纸。首次输入即切为实际内容，手机填写时只预览有内容的当前段落。示例视图不会写入个人稿。新增条目先预览，确认前不写入草稿、分享或成品。测试时使用虚构文件并检查网络请求，确认只在选择 PDF 后加载解析器，取消或重复导入不影响已有稿件。

从新建到导出沿用同一份简历 JSON。`src/lib/templates/samples.ts` 分开处理空结构、只供查看的版式示例和用户主动创建的示例稿。`src/lib/storage/authoring.ts` 定义试填、月份校验和纸外下一步。参见[交互与 json-render 对照](../workspace/content/research/12-空白简历与结构化预览.md)。

## 接口与验证

执行 `pnpm openapi:gen` 从 `../backend/openapi.json` 生成并格式化 `src/api/`。需要使用独立契约时可传入 `OPENAPI_SCHEMA_URL`。生成目录由工具维护。上传用 File，下载用 Blob，简历数据在加载、保存和下载时按现行契约校验。仅有明确账号归属的云端缓存可继续同步。

执行 `pnpm test` 验证试填、排序、导入、排版和写作示例。执行 `pnpm format:check`、`pnpm lint`、`pnpm types:check` 与 `pnpm build` 检查交付。浏览器与真实 API 联验见[后端运行说明](../backend/README.md)。回归只使用独立数据库、虚构稿件及浏览器上下文。

## 纸面工作台

`/resume/:id` 沿用稿件 ID、`cvory:v1:drafts` 与原有服务。继续本机稿需要相同的协议、主机、端口及浏览器配置。Compose 默认入口为 [4399](http://127.0.0.1:4399/)，另开开发端口会使用独立存储。

桌面用章节开关控制显隐，左侧表单按章节折叠，点右侧纸面定位到对应字段。起止月份由 `MonthPicker` 组合 shadcn/ui 的 Popover、Select 和 ToggleGroup，按月点选或粘贴已有年月。窄桌面折叠章节，手机在章节、填写、预览和排版之间切换。试填与试排只在确认后写稿。排版采用随包提供的 Noto Sans SC、Noto Serif SC [字体子集](public/licenses/noto-sc.txt)，整页视图保留 A4 行宽，校对页显示下载前的问题。详见[两端设计和操作状态](../workspace/content/design/05-以纸面为中心的简历制作.md)。

## 公开首页与检索

默认本地运行，无需填写域名。打开首页、八款模板详情、三篇 `/guides/[slug]` 制作指南、`/robots.txt`、`/sitemap.xml` 和 `/llms.txt` 可在本机检查抓取结果。公开页面的规范网址和分享卡片地址跟随当前回环地址及端口，本地页面带有 `noindex`。

对外发布时，在运行前端的环境或本目录的 `.env.local` 设置 `SITE_URL` 为实际 HTTPS 根地址，再重启服务。Compose 从仓库根目录的 `.env` 读取该项。首页、指南和模板详情使用同一地址生成 canonical、Open Graph、JSON-LD 和网站地图。授权回调、账号、管理、我的简历、编辑、分享和打印页面始终标记为禁止收录。

公开问答写在 `src/lib/site/content.ts`，制作指南在 `src/lib/site/guides.ts`，模板定义见 `src/lib/templates/presets.ts`。`src/lib/templates/samples.ts` 提供职场和应届示例。示例或版式变更后分别试写，按八个模板导出首页 PNG。将首页缩略图和详情占位图存为 `public/templates/{id}.webp` 与 `graduate-{id}.webp`（960 × 1358），用前三款职场纸样更新 `public/brand/share.png`（1200 × 630）。详情和编辑器使用实时纸面组件。

改动公开页面时，在本机核对首页、指南和模板详情的标题、规范网址与分享图，确认站点地图仅列出公开页面，个人稿件及分享、打印入口均返回禁止索引指令。

启动前端正式构建后，在 `backend/` 使用 `FRONTEND_INTERNAL_URL=http://127.0.0.1:4396 node --test tests/guest.test.cjs` 验证公开页面、模板和游客制作，端口按实际服务调整。首页登录、混合来源筛选、续写和真实导出由[隔离集成测试](../backend/README.md)覆盖。搜索平台是否收录和引用需在上线后单独观测。
