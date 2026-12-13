# GitHub 简历模板与中文纸面排版

2026-12-13 · 通过 GitHub 检索简历制作工具与排版项目，查阅 README、许可文件和代表性模板。以下链接指向上游，版本可能变化。

## 从纸面选模板

在首页点「对比模板」，先看同一份履历里日期、职位和项目描述的相对位置。点纸样进入详情，或直接用该款新建。已有简历在编辑器内换款，单独设置过的样式继续生效。比较默认效果时可在排版面板恢复模板默认。

| 简序纸样 | 参考与取舍 | 适合的内容 |
| --- | --- | --- |
| [经典单栏](http://127.0.0.1:4399/templates/classic-single) | 对照[老鱼编辑器](06-老鱼简历自定义编辑拆解.md)的实际 A4 截图，姓名与联系方式分层，照片靠右，粗体模块名下用通栏线，单位与日期分居两端，岗位另起一行 | 需要快速辨认公司、岗位与任期的经历 |
| [紧凑单栏](http://127.0.0.1:4399/templates/compact-single) | 参考工程简历的同行信息组织，用蓝色竖线和浅底标示模块，合并单位与岗位，保留正文可读字号 | 同一页需要容纳更多项目 |
| [中文书简](http://127.0.0.1:4399/templates/chinese-letter) | 姓名居中，照片侧留位，章节标题两侧细线，宋体长段落首行缩进，列表保持独立缩进 | 项目说明、研究经历与成段中文 |

## 已接入的开源模板

2026-12-13 更新。以下五款均已接入首页、模板详情、我的简历、导入与编辑器换款流程。上游文件按固定提交追踪，模板详情页可查看来源和许可。MIT 允许商业使用，分发副本或实质性部分时保留版权和许可声明。

| 简序纸样 | 固定版本 | 保留的版式规则 |
| --- | --- | --- |
| [清简技术](http://127.0.0.1:4399/templates/billryan-zh) | [billryan/resume 中文分支](https://github.com/billryan/resume/blob/4393ef6bb910f381aee586214abe903269de16b7/resume.cls) | 居中姓名和联系信息、左对齐章节细线、右对齐任期、斜体岗位 |
| [现代职场](http://127.0.0.1:4399/templates/modern-cv) | [modern-cv](https://github.com/ptsouchlos/modern-cv/blob/fd1f6e97890f9b23505515dcc6a6e289ed250d29/src/resume.typ) | 标题右侧延伸线，首行单位与地点，次行岗位与时间 |
| [学术简章](http://127.0.0.1:4399/templates/rendercv-harvard) | [RenderCV Harvard](https://github.com/rendercv/rendercv/blob/43d4299e96b2926f5cd269298994ea07995ae98d/src/rendercv/schema/models/design/other_themes/harvard.yaml) | 无图标圆点分隔，居中短线，单位与岗位同行 |
| [紫墨书卷](http://127.0.0.1:4399/templates/rendercv-ink) | [RenderCV Ink](https://github.com/rendercv/rendercv/blob/43d4299e96b2926f5cd269298994ea07995ae98d/src/rendercv/schema/models/design/other_themes/ink.yaml) | 左对齐大姓名、竖线分隔、无边线标题、地点随单位 |
| [青玉简报](http://127.0.0.1:4399/templates/rendercv-opal) | [RenderCV Opal](https://github.com/rendercv/rendercv/blob/43d4299e96b2926f5cd269298994ea07995ae98d/src/rendercv/schema/models/design/other_themes/opal.yaml) | 居中青绿色标题、图标和圆点、同行斜体岗位与空心列表 |

前两款将 LaTeX 与 Typst 版式规则移植到共享纸面组件，后三款从上游 YAML 提取主题参数为 `rendercv.json`。中文字体栈、字号档位、单栏 A4、头像和联系方式按简序字段适配。未引入上游编译器、示例履历、图标包或字体。照片对齐与个人样式优先，换款不改经历数据。

### 本机验收

- Chrome 桌面 1440px、手机视口 390px 逐款从对比弹窗进入详情，用空稿填写姓名、邮箱、单位、岗位、日期和富文本。换到下一款再切回，刷新后核对预览，实际下载 PDF、Word、PNG。共 16 条路径、48 次下载。
- 本机 NestJS 导出接口使用 1 条与 28 条经历两组数据，每款分别输出三种格式。核对 PDF 页数与尾条、PNG 单页或 ZIP 页数、Word 可编辑条目和各款样式。
- LibreOffice 使用 Noto CJK 打开八份示例 Word，核对姓名、章节与末句。缺少中文字体的环境可能显示方框。Word 分页受阅读器与字体影响，固定版式投递优先选 PDF。手机为 Chrome 模拟视口。

## 上游模板索引

优先用前两项评估中文与英文纸面，用两款 Web 工具检查选款和读回流程。具体移植范围见上表。

| 项目与可查看的样张或源文件 | 许可入口 | 在简序中的用途与约束 |
| --- | --- | --- |
| billryan/resume [简体中文示例](https://github.com/billryan/resume/blob/zh_CN/resume.tex) · [版式类](https://github.com/billryan/resume/blob/zh_CN/resume.cls) | [MIT](https://github.com/billryan/resume/blob/zh_CN/LICENSE) | 查看中文章节线、单位与右对齐日期。XeLaTeX 字体须单独核对 |
| RenderCV [Classic](https://github.com/rendercv/rendercv/blob/main/examples/John_Doe_ClassicTheme_CV.pdf) · [Engineeringresumes](https://github.com/rendercv/rendercv/blob/main/examples/John_Doe_EngineeringresumesTheme_CV.pdf) · [Harvard](https://github.com/rendercv/rendercv/blob/main/examples/John_Doe_HarvardTheme_CV.pdf) | [MIT](https://github.com/rendercv/rendercv/blob/HEAD/LICENSE) | 对照同一内容的密度与层级，沿用简序的内容与主题分离 |
| [Reactive Resume 模板库](https://github.com/reactive-resume/reactive-resume#readme) | [MIT](https://github.com/reactive-resume/reactive-resume/blob/HEAD/LICENSE) | 参考单栏、双栏筛选和本稿预览。上游 ATS 标签不能证明简序通过招聘系统测试 |
| [OpenResume 编辑与解析](https://github.com/xitanggg/open-resume#readme) | [AGPL-3.0](https://github.com/xitanggg/open-resume/blob/HEAD/LICENSE) | 对照单栏阅读顺序与 PDF 文本提取，仅研究交互 |
| Awesome-CV [LaTeX 类文件](https://github.com/posquit0/Awesome-CV/blob/HEAD/awesome-cv.cls) | 类文件声明 LPPL 1.3c | 观察姓名、职位、联系方式的字重差异，单独核对示例与字体 |
| modern-cv [样张一](https://github.com/ptsouchlos/modern-cv/blob/HEAD/assets/images/resume.png) · [样张二](https://github.com/ptsouchlos/modern-cv/blob/HEAD/assets/images/resume2.png) | [MIT](https://github.com/ptsouchlos/modern-cv/blob/HEAD/LICENSE) | 对照一行多字段的留白，Typst 与图标依赖独立评估 |
| brilliant-CV [Typst 模板](https://typst.app/universe/package/brilliant-cv) | [Apache-2.0](https://github.com/yunanwg/brilliant-CV/blob/HEAD/LICENSE) | 参考多语言模块与强调色，避免引入第二套导出链 |
| [Auto Typst Resume Template 中文说明](https://github.com/NorthSecond/Auto_Typst_Resume_Template/blob/HEAD/readme-zh.md) | [上游说明](https://github.com/NorthSecond/Auto_Typst_Resume_Template#readme)标注 v2.1.0 起 CC BY-NC 4.0 | 中文 A4 视觉对照，排除商用素材接入 |

## 实施与回归

保留三份上游许可于 `frontend/public/licenses/`。升级模板时同步核对来源版本、许可文件与提取参数。

- 修改预设、纸面组件或字体后，用同一份示例通过服务端导出，更新模板库 WebP 和分享图。检查有照片、隐藏照片、长单位名和跨页经历。
- 用短稿和长稿检查 PDF 姓名与页数、多页 PNG 压缩包张数、Word 条目数量与标题样式。Word 由阅读器重新排版，预览分页为估算，投递前以导出 PDF 为准。
- 编辑器和导出的参数边界见[在线简历制作设计](../design/01-在线简历制作设计.md)。
