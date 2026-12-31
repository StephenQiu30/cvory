# CVory · 简序项目结构与服务设计规范

本文档定义简序（CVory）仓库的目录组织规范、`frontend/` 与 `backend/` 的模块划分约定，以及当前 Docker Compose 容器化服务的整体设计。上游产品与技术依据见 [技术选型与系统架构设计](workspace/content/design/02-技术选型与系统架构设计.md) 与 [在线简历制作执行计划](workspace/content/plan/01-在线简历制作执行计划.md)。

后端采用 NestJS + TypeScript + Prisma ORM，数据库使用 PostgreSQL，对象存储复用现有 MinIO。[运行与联验](backend/README.md) · [服务验收与恢复](workspace/content/plan/02-后端服务验收.md)

## 1. 仓库顶层结构

仓库采用**平级独立目录**组织，产品前端、产品后端与项目知识库各自独立管理依赖与构建，避免交叉耦合：

```text
/
├── frontend/            # 产品前端（Next.js + shadcn/ui Radix + Tailwind CSS + Axios + @umijs/openapi + Tiptap）
├── backend/             # 产品后端（NestJS + Prisma + Redis + MinIO + Playwright）
├── agent/               # 可选 Agent 服务（NestJS + Fastify + Prisma + Pi）
├── workspace/           # 项目知识库（Fumadocs，独立构建与运行）
├── docker-compose.yml   # 编排简序前端、后端与知识库
├── CONTRIBUTING.md      # 协作流程、提交规范与验证命令
├── LICENSE              # MIT 开源协议
├── PROJECT.md           # 本文档：目录规范与服务架构设计
├── BACKLOG.md           # 产品工作项实施状态
└── README.md            # 仓库入口说明
```

[Agent 服务运行与验证](agent/README.md) · [Agent 架构设计](workspace/content/design/07-Agent服务技术选型与架构设计.md)。Agent 沿用后端 NestJS 模块化与 Google TypeScript 规范，独立管理数据库和依赖。Compose 默认关闭 agent profile。

**跨端协同原则**：
- 工作经历条目用 `title`、`department`、`subtitle`、`location` 分别保存公司、部门、岗位和城市。部门可选，显式空字符串表示留空。Markdown 编辑在日期列之后用可选的 `部门：名称` 列表示部门。经典单栏将公司、部门、岗位、城市与日期放在同一标题行，空间不足时换行。
- **REST 契约单一来源**：由 `backend/`的 NestJS 服务提供 OpenAPI JSON（`/api/openapi.json`），`frontend/` 使用 `@umijs/openapi` 自动生成请求函数与 TypeScript 类型。
- **单一现行数据契约与零历史包袱（NFR-CV-03 / SRC-CV-10）**：不做任何向后兼容，**不保留历史数据库迁移文件**；`frontend/` 与 `backend/` 严格校验现行契约版本号（`contract_version == 1`），拒绝不受支持的格式写入。
- **代码与设计规范**：`frontend/` 遵循 **Vercel 设计规范**（视觉、无障碍交互与 React / Next.js 工程最佳实践，配 Prettier + ESLint）；`backend/` 遵循 **NestJS 模块化分层规范** 与 **Google TypeScript Style Guide**（TypeScript 严格模式、ESLint + Prettier 与 Node 测试运行器）。

---

## 2. `frontend/` 目录设计规范

技术栈：`Next.js (App Router)` + `shadcn/ui (Radix UI)` + `Tailwind CSS` + `Axios` + `@umijs/openapi` + `Tiptap (MIT)` + `Prettier / ESLint`。

```text
frontend/
├── public/
│   └── manifest.webmanifest   # 应用清单
├── src/
│   ├── app/                   # Next.js App Router 路由层
│   │   ├── layout.tsx         # 根布局与字体
│   │   ├── page.tsx           # `/` 模板库（十二款纸样，职场／应届示例，放大、试写、建空稿与续写）
│   │   ├── auth/callback/     # 第三方授权回调，仅回传一次性授权码
│   │   ├── admin/             # 平台概览、用户、简历、日志和系统
│   │   ├── account/           # 当前登录账号与稿件管理入口
│   │   ├── resumes/
│   │   │   └── page.tsx       # `/resumes` 我的简历（本机草稿与账号稿管理、模板选用、Markdown 速写、文件/粘贴导入预览、私人 JSON 导出）
│   │   ├── templates/
│   │   │   └── [id]/
│   │   │       └── page.tsx   # `/templates/:id` 模板纸样详情页（实时试色、字体与间距试排，带入配置新建草稿）
│   │   ├── resume/
│   │   │   └── [id]/
│   │   │       └── page.tsx   # `/resume/:id` 章节目录、当前章表单、可就地编辑的 A4 实时预览。手机分屏切换，整稿试排与投递前校对
│   │   ├── share/
│   │   │   └── [token]/
│   │   │       └── page.tsx   # `/share/:token` 在线只读分享页
│   │   └── print/
│   │       └── [id]/
│   │           └── page.tsx   # `/print/:id` 纯净 A4 打印路由（本地预览，服务端打印使用 /print/render）
│   ├── components/
│   │   ├── ui/                # shadcn/ui (Radix Primitives) 基础组件，严禁混入业务逻辑
│   │   ├── shared/            # 搜索与反馈、菜单、表单与确认弹窗、稿件状态、时间
│   │   ├── layout/            # BasicLayout、公共导航、页头、表格与编辑工作区
│   │   ├── admin/             # 管理区导航、检索分页、操作确认、状态与日志明细
│   │   ├── editor/            # 条目表单、试填与撤销、照片、Tiptap、Markdown、STAR 参考、试排与校对
│   │   ├── preview/           # ResumePaper 渲染，PaperPreview 测量与缩放，PaperFrame 维护屏幕外框
│   │   ├── export/            # 导出格式、下载操作与结果反馈
│   │   ├── templates/         # 模板库与详情、Markdown 速写、多稿管理列表与导入预览
│   │   └── auth/              # 登录注册弹窗、账号菜单与游客单稿认领
│   ├── api/                   # @umijs/openapi 自动生成的接口与类型（禁止手工修改）
│   ├── lib/
│   │   ├── request.ts         # Axios 实例、JWT Access/Refresh 自动续期与 409 拦截器（供 @umijs/openapi 调用）
│   │   ├── contract/          # 单一现行简历 JSON 契约（含扩展预设模块与自定义模块）
│   │   ├── storage/           # 游客本机草稿缓存与防抖自动保存状态机
│   │   └── utils.ts           # 通用工具函数
├── openapi.config.mts         # @umijs/openapi 生成配置，默认读取 backend/openapi.json
├── components.json            # shadcn/ui Radix 配置
├── next.config.ts             # Next.js 配置（standalone 输出）
├── Dockerfile
└── package.json
```

### 前端工程约定
1. **一套模板驱动预览与导出**：`components/preview/` 为唯一纸面真相源，编辑实时预览、只读分享页与后端 Playwright 打印页完全复用同一套 React/Tailwind 组件，PDF 由这份 A4 纸面打印，PNG 从 PDF 逐页生成，Word 从纸面转换为可编辑的文档元素。三种成品共用字段顺序、显隐、头像和样式来源。
2. **Vercel 设计与工程规范**：页面布局与无障碍交互参考 Vercel。产品控件执行下方「产品界面组件规范」。
3. **接口生成目录只读**：`src/api/` 直接维护在 `src/` 下（不额外套 `services/` 目录），仅由 `pnpm openapi:gen` 根据后端 `backend/openapi.json`自动生成；Axios 统一封装与 JWT 续期、错误处理收口在 `src/lib/request.ts`。
4. **提交与验收**遵循仓库统一的[贡献指南](CONTRIBUTING.md)。

### 产品界面组件规范

账号头像与简历照片独立。编辑资料时先本地预览，保存时通过 `POST /api/uploads/avatar` 上传，再用 `PATCH /api/auth/me` 的 `avatar_key` 绑定本人的图片。省略保留，空字符串移除关联，账号响应通过 `avatar_url` 提供展示地址。部署前需按 Prisma 模型为 `users` 增加可空的 `avatar_key varchar(128)` 列。

桌面公共顶栏使用 `NavigationMenu`。直接入口用 `NavigationMenuLink asChild` 组合 Next.js Link。模板和示例用 `DropdownMenu` 分组，`ActionMenuContent` 把 Radix 的 `Portal` 挂到对应导航项内，保证键盘与读屏定位。820 px 及以下使用顶部 `Sheet`，选择后关闭，Esc 返回触发按钮。访客点击「登录」原地打开登录注册弹窗（`AuthDialog`）。邮箱密码表单复用共享输入控件，GitHub / Google 按服务端配置展示。头像菜单分组展示账号身份、常用页面和退出操作。编辑器内的同步、分享与我的账号未登录态复用同一份登录弹窗。[导航组件](https://ui.shadcn.com/docs/components/radix/navigation-menu) · [官方弹窗](https://ui.shadcn.com/docs/components/radix/dialog)

首页、「我的简历」和「我的账号」只使用 `BasicLayout`，顶栏背景铺满视口，导航内容、正文与页脚共用 80rem 容器和响应式边距。站点页脚由 `SiteFooter` 维护制作帮助、开源社区、友情链接和作者署名。友情链接仅列出作者公开的 GitHub 项目，使用静态清单，分享页和编辑器保留各自的底栏。试写区使用原生 Card、ToggleGroup 和 ButtonGroup，纸面预览保留在卡片内。首页示例与正式编辑器共享 WritingHeader、SectionActions、EditHistory、BasicInfoEditor、SectionFields 和 PaperNavigation。示例只在内存中编辑，保存副本时再带入当前内容与头像。登录状态不改变布局、卡片列数或动效。账号入口统一在头像菜单。账号菜单和个人区共用显示名称与首字头像。编辑资料使用 `FormDialog`，只更新当前账号的显示名称，留空时回退到邮箱前缀。登录邮箱、登录方式和角色只读。简历姓名、证件照和本机稿件独立维护，登录不自动上传。

外观由根布局的 `next-themes` 管理。浅色、深色与跟随系统保存在当前浏览器，公共顶栏和编辑器「更多」复用单选菜单。A4 纸张、正文和稿件主题色由模板控制。[Next.js 主题切换](https://ui.shadcn.com/docs/dark-mode/next)

产品界面采用 `frontend/components.json` 中的 **shadcn/ui Radix Nova、Neutral、Lucide**。浅色与深色主题由 `src/app/globals.css` 的预设语义变量提供。首页参考 Linear 的导航、标题与交互区布局，浅色沿用 Vercel 的黑白灰层次，深色用近黑背景。按钮、字段、菜单和焦点环直接使用组件预设。[shadcn/ui 主题](https://ui.shadcn.com/docs/theming) · [Vercel 界面指南](https://vercel.com/design/guidelines)

- 基础组件统一从 `@/components/ui` 对应文件导入。在 `frontend/` 使用 shadcn CLI 安装或更新，审阅 registry 差异后按仓库 Prettier 格式化。组件内的默认颜色、字阶、边框、圆角、内边距、悬停、焦点、禁用与校验状态遵循官方 `radix-nova` 原生预设，不在 `globals.css` 中添加覆盖 `[data-slot=*]` 或自定义网格/布局类的非必要产品 UI CSS（`globals.css` 仅保留官方主题变量、`@layer base` 与 A4 纸面渲染 `.resume-paper` 规则）。业务页面优先使用官方 `variant`、`size` 与原生组件组合，`className` 仅用于位置、列宽、排列、滚动及响应式布局。
- 同一用途的控件只维护一份。头像选择统一用 `AvatarFileInput`，折叠区使用 `Disclosure` 组合 shadcn `Collapsible`，需要保留草稿时指定 `keepMounted`。跨页面的搜索与清空、空态与错误重试、更多菜单、输入与确认弹窗、稿件保存状态和时间显示放在 `components/shared/`。页面标题复用 `layout/headings.tsx`。正文、行内文字和语义标题使用 `ui/typeset.tsx` 的 `Text` 和 `Heading`。制作指南和助手回复由 `Typeset` 应用 [shadcn Typeset](https://ui.shadcn.com/docs/typeset) 的段落间距和行高。A4 纸面和富文本编辑区保留原有排版。页面传入数据、操作和布局约束，组件负责视觉状态与键盘行为。
- 悬浮助手和求职准备使用 [assistant-ui Elements](https://www.assistant-ui.com/elements) 的独立组件。对话区在 `ChatPanel` 内组合 shadcn `MessageScroller`、`Message`、`Bubble`，输入区使用 `Composer` 和 `InputGroup`。授权预览用 `ModelSelector` 显示服务端允许的模型，切换后重新预览。产品文字复用 `Text`、`Heading` 和 `Typeset`，组件源码和更新方法见[前端说明](frontend/README.md#文字与消息组件)。
- 站点、编辑器和助手顶栏统一读取根布局的 `--navbar-height`，助手挂载到页面外仍能继承高度。侧栏和顶栏不画分割线，浮窗通过阴影区分层级。保留键盘焦点、调整柄和表单状态反馈。
- `pnpm lint` 检查产品页和业务组件是否绕开共享封装直接引入弹窗、确认框、下拉菜单容器、空态、提示、选择器触发按钮和输入框。新增展示方式时先扩展对应的共享组件。菜单项和选择项仍使用 shadcn/ui 原生组件。
- 首页动效直接使用 [React Bits 官方注册表](https://reactbits.dev/r/registry.json) 的 TS-TW 组件，源码位于 `frontend/src/components/react-bits`（[许可](frontend/public/licenses/react-bits.txt)）。标题使用 BlurText，宽屏示例使用 CardSwap，新建按钮使用预设 Button，模板标题使用 ShinyText，封面使用 TiltedCard，分区与登录插图使用 AnimatedContent，切换版式使用 FadeContent，指针光影复用 SpotlightCard。保留本地的语义标签、服务端可见性、React 生命周期及减少动态效果适配。更新时排除 CardSwap 演示素材。
- 我的简历和编辑器复用 AnimatedContent、FadeContent 和 SpotlightCard。稿件封面仅在卡片视图悬停时显示光影。表单过渡使用 FadeContent 的 `replayKey` 标识章节、条目或 Markdown 模式，不用 React 的 `key` 重建输入控件。正文、光标、自动保存和实时排版变化均不触发过渡。试换模板仅淡入候选版式，校对只移动操作区。
- 通用控件反馈与静态纸张样式在 `frontend/src/app/motion.css` 维护。动效不拦截操作，触屏无需悬停。减少动态效果和打印时保持静态。试写仅在版式切换时过渡，输入、分页和导出文件不参与动画。
- 带加载状态的操作使用 `PendingButton`。提交时禁用按钮并标注 `aria-busy`，加载图标不参与按钮的可访问名称。失败后保留用户输入和重试入口。
- 领域控件由所属模块统一维护。头像菜单、账号页和用户表格共用 `auth/account-identity.tsx` 中的 `RoleBadge`，普通用户与管理员使用相同的描边、尺寸和图标位置。模板选择和纸样封面分别复用 `TemplateSelect`、`TemplateCover`。屏幕上的纸张统一由 `PaperFrame` 裁切白底圆角并绘制轻阴影，滚动容器用 `PaperViewport` 为阴影留出空间。可点击封面用 `PaperCover`。页面不再给纸张加描边。打印与导出保留模板的章节线，去掉屏幕装饰和编辑提示。
- 界面文案以字段名、动作和结果为主。格式限制在文件选择处说明一次，保留分享范围、覆盖和删除的后果以及可执行的错误提示。
- 纸面联系方式与求职字段使用对应的 Lucide 图标，保留字段值及有效链接。隐藏或空字段连同图标一起省略。
- 主操作、导航与业务菜单项使用清楚的文字。更多操作、展开、拖动和富文本等紧凑操作使用与动作对应的 Lucide 图标，配可访问名称和桌面提示。同一动作在各处使用同一图标，隐藏字段用 `EyeOff`，移除头像用 `Trash2`，更多操作用 `Ellipsis`。处理中的操作用文字反馈，下拉箭头、选中标记和颜色样本保留其控件语义。
- 全部产品页使用 `BasicLayout`。布局层统一维护 `Navbar`、`Content`、`Footer` 的宽度和间距。账号、稿件与管理页复用 `PageHeader`。编辑器通过 `EditorLayout` 向同一布局传入文档工具栏和工作区，手机底栏切换视图。只读分享页使用精简导航，打印只渲染正文。
- 主站与编辑工具栏共用 `SiteBrand`。站点导航数据在 `components/layout/navigation-config.ts` 维护，账号区预留固定宽度。路由由导航组件识别，业务页不传选中态。返回模板和指南锚点使用 `BackLink`，保留原生片段导航。内容分区使用 `PageSection`，简历检索、来源筛选和视图切换由 `ResumeToolbar` 组合。
- 图标操作复用 `IconButton` 与 shadcn Button 的尺寸、变体、焦点和禁用反馈。窄屏触控区域由 `globals.css` 的 `mobile-control` 和 `mobile-icon` 维护。紧凑工具栏使用 `compact`，避免挤压输入区。React Bits 入场和切换参数归入 `components/motion/presets.ts`，业务组件只决定触发条件。不要将正文、光标位置或保存时间作为动画重播键。
- 仅管理员的头像下拉菜单显示「平台管理」。`/admin` 沿用 `BasicLayout`，不设单独侧栏或主导航项。`AdminSection` 在内容区统一提供概览、用户、简历、日志和系统导航。列表复用检索、分页、状态徽章和加载反馈，日志详情使用 `Dialog`，账号变更、撤销分享和平台开关使用 `AlertDialog`。服务端逐次验证会话和管理员权限。[头像菜单](https://ui.shadcn.com/docs/components/radix/dropdown-menu#avatar) · [表格示例](https://ui.shadcn.com/examples/tasks)
- 首页 `ResumeStart` 在新建与导入下方展示可编辑的示例稿。主标题和章节标题复用 `IntroHeading` 与 `SectionHeading`，试写区用 `Card` 组合章节单选组、表单和纸面。试写复用 Tiptap、月份选择、撤销历史与 A4 预览。两种示例在当前页分别维护，试排和下载不建稿，只有「保存副本并继续编辑」将当前示例写入本机。`ResumeComposer` 复用 `InputGroup` 并接受拖放。已有文字时，`TemplateChoice` 让顶栏和模板卡都在当前页切换版式，只共享选款和是否正在输入。正文不写入链接。`TemplateStudio` 提供职场或应届示例，模板库从四款展开到十二款。821 px 起四列，更窄时两列。
- 缩略纸样复用 `PaperFrame` 和静态 `TemplateSample`。粘贴内容用 `PaperPreview` 试排，`PaperViewer` 放大，按屏阅读与整页预览共用一份数据。空输入时，模板卡可进详情再返回原款。示例写法和试写沿用同一份内容。顶栏聚焦模板与我的简历。指南和常见问题保留正文和页脚入口，问答与结构化数据同源。[首页取舍](workspace/content/research/13-AI产品首页与简历导入.md)
- `/templates/[id]` 中「用此模板」只带入版式，「试写示例」另建一份含虚构资料的稿件。首页与「我的简历」共用模板缩略图。首页登录成功进入 `/resumes`，编辑器登录保留当前文档，模板和指南页保持原位置。
- 「我的简历」默认用 Item 列表展示，支持切换 Card。`ResumeCard` 共用 DropdownMenu 与实际纸样。封面、稿名进入编辑。卡片和列表可按模板、稿名搜索，按更新时间倒序排列，本机稿与云端稿并存时按保存位置筛选。分享、下载可直接操作。列表的更多菜单提供改名、复制、备份和删除。有稿时收起新建选款区，空态可直接开空白稿。支持导入与 Markdown 速写。[Radix Card](https://ui.shadcn.com/docs/components/radix/card) · [Radix Item](https://ui.shadcn.com/docs/components/radix/item)
- 表单组合 `FieldGroup`、`Field`、`FieldSet`、`FieldLegend`、`FieldLabel`、`Input`、`Textarea`、`Select`、`Switch` 与 `FieldError`。校验状态同时标注 `Field` 的 `data-invalid` 与控件的 `aria-invalid`/`aria-describedby`。选项切换用 `ToggleGroup`，格式开关用 `Toggle`，折叠参考用 `Collapsible` + `ItemGroup`，带动作的输入框及富文本输入区组合 `InputGroup`。对话、确认、侧栏和视图切换分别用 `Dialog`（取消使用 `DialogClose` + `variant="outline"`）、`AlertDialog`、`Sheet`（底部操作使用 `SheetFooter` + `SheetClose`）、`Tabs`。状态与分隔使用 `Badge`、`Empty`（操作放在 `EmptyContent`）、`Separator`、`Skeleton`、`Spinner`。
- 操作结果统一调用 [useToast](frontend/src/components/shared/notifications.tsx)。根布局挂载一次，使用项目已有的 [Radix Toast](https://www.radix-ui.com/primitives/docs/components/toast)、shadcn/ui Item 和 Button。主动操作与后台请求分别使用即时和礼貌播报。错误说清下一步，只展示已知业务文案。字段校验保留 `FieldError`，需要作决定时才打开确认框。重试、备份入口在通知关闭后仍可用。[通知与恢复](workspace/content/design/05-以纸面为中心的简历制作.md#操作通知与恢复)
- 页面主要区域用留白、底色与对齐区分。编辑器的顶栏统一铺满视口，只有一道下边界。目录行复用 `Item` 与 `Button`，显隐开关放在「管理」中。中栏只显示当前章的 `FieldGroup` 或整稿排版，预览工具栏保留缩放、切换模式和排版入口。避免给字段组和纸面段落重复套框。输入框、选择器、富文本输入组、卡片和表格保留 Radix Nova 默认边框、焦点和校验状态。纸张保留白底与清楚的页间距。
- 工作台按 CSS 视口宽度适配。1081px 起从左到右为章节目录、当前章表单、A4 实时预览，独立滚动。821–1080px 的章节栏通过 Sheet 打开。820px 及以下共用一组「章节、填写、预览、排版」Tabs。点击纸面按章节 ID、条目 ID 和字段定位表单。点章节旁的笔或开启「纸面编辑」后点字段，使用锚定在对应位置的非模态 `Popover`，与表单共用同一份内容、撤销历史和保存队列。纸面本身不插入控件，空稿示例、试填、分享和成品禁用就地编辑。用项目的 Popover、Select、ToggleGroup 组合月份选择器。文档仍保存 `YYYY-MM`，开启「至今」保留原结束月。已有内容即时写回，新条目与自定义章节先试填再确认。下一章跟随可见顺序，未输入的空章可跳过。键盘撤销要区分文本输入与文档操作。隐藏保留私稿，公开和成品只含可见内容。

- 新建用 `blankResume` 生成空内容和职场或应届章节结构。空稿编辑器可用 `emptyPaperExample` 在纸外标明「版式示例」，支持切回白纸和从示例定位空字段。首项输入后预览只绘制本人内容，字段提示留在表单。`nextPaperAction` 从当前校对结果和章节顺序给出一项可选操作。示例视图与试填条目不传给备份、分享、校对和成品。只有「试写示例」复制虚构数据为独立稿。[空稿与渲染选型](workspace/content/research/12-空白简历与结构化预览.md)
- 管理章节与经历条目复用 `SortableList`。两端支持拖拽、键盘及上移／下移，确认移动后按稳定 ID 更新当前稿的顺序，预览与 Markdown 读取同一份数据。
- 「我的简历」按账号合并远端摘要与本机缓存。摘要中的头像遵循本稿可见设置。登录及退出后重新核对稿件归属；缺失或无权访问的稿件在编辑入口显示状态和返回操作。
- 首页可拖入一份文件，或展开「导入简历」后选择文件或粘贴正文。`read-import.ts` 在本机读取文字 PDF、Markdown 和 TXT，Word 经简序服务提取。DOCX 解析保留表格中的章节标题与经历制表位，前端同时使用富文本标记和 Word 行结构区分单位、职位、日期与城市。`useResumeImport` 在识别明确时直接建独立本机稿。部分页缺文字、归属不明、已有粘贴正文时另选文件，以及从指南或稿件区导入时，先用 `ImportReview` 核对。取消或失败不建稿。稿件菜单另提供私人 JSON 导出。[支持格式与限制](workspace/content/requirement/08-在线制作与Word边界.md)
- 编辑器通过 `PrintReview` 先校对再下载，可返回定位具体错误。稿件卡的下载菜单与有效分享页使用 `ResumeExportButton`，三处共用文件生成逻辑。文件名建议与清理集中在 `lib/storage/download-name.ts`，校对页可改本次下载名，不回写稿件或请求快照。提供 PDF、可编辑 Word 与 PNG，多页 PNG 打包为 ZIP。下载不会自动公开。
- 字体、字号、行距、段间距和强调色可跟随模板或写入本稿的 `content.style_overrides`。整页预览、手机排版缩略图、试排与导出校对共用 `PaperPreview` 和 `PaperNavigation`。当前页只属于编辑会话，试排有独立页码，支持连续滚动。试换及一页试排先比较再应用，取消保留原值。照片、显隐和手动对齐随稿保存，默认位置和图框取自模板。手机填写时可按需展开当前段落的实时预览。试换应用时只更改模板与样式。[十二款模板照片规格](workspace/content/design/01-在线简历制作设计.md#模板与个人排版)
- 交接以[工作台设计](workspace/content/design/05-以纸面为中心的简历制作.md)、组件实现和 Chrome 双端实图为准。核对弹层回焦、键盘导航、字段错误和低矮视口。整页模式在支持 `column-wrap: wrap` 的浏览器按 A4 分片，其他浏览器标记估算。按屏阅读只改变显示。预览、分享、打印复用纸面与本地字体，页数以实际导出核验。

---

## 3. `backend/` 目录设计规范

使用 Node.js 24 和 pnpm。遵循 NestJS **模块化单体（Modular Monolith）** 四层分区（`config/`、`common/`、`core/`、`modules/`）与 **Google TypeScript Style Guide**，每个业务域自治并通过模块 `index.ts` 暴露公共接口，依赖通过 NestJS DI 注入。

```text
backend/
├── openapi.json                       # HTTP 契约、请求校验和客户端生成依据
├── eslint.config.mjs                  # Google TypeScript Style Guide + NestJS ESLint 规则
├── prisma/schema.prisma               # User、Resume、ResumeClaim 表映射
├── prisma.config.ts                   # Prisma CLI 连接配置
├── src/
│   ├── main.ts                        # NestJS 应用引导、全局前缀、Swagger 与 CORS
│   ├── app.module.ts                  # 根模块，聚合基础设施与业务域模块
│   ├── config/                        # 集中式环境变量解析与 PostgreSQL URL 校验
│   ├── common/                        # 无状态跨模块公共能力
│   │   ├── constants/                 # 共享常量（如 5 MiB 上传上限）
│   │   ├── contract/                  # OpenAPI 加载、Ajv 管道装饰器与公开字段筛选
│   │   ├── errors/                    # 统一 HTTP 异常封装
│   │   ├── pdf/                       # PDFium 文本提取与 PNG 逐页栅格化
│   │   └── utils/                     # 通用纯工具函数（ID 生成等）
│   ├── core/                          # 全局有状态基础设施模块（CoreModule 统一聚合）
│   │   ├── database/                  # PrismaService 与数据库连接生命周期
│   │   └── cache/                     # RedisService 与缓存生命周期
│   ├── modules/                       # 按业务边界自治划分的八大领域模块（每模块以 index.ts 暴露门面）
│   │   ├── health/                    # 存活/就绪探针、OpenAPI JSON 与 ReDoc
│   │   ├── auth/                      # OAuth、JWT 轮换/撤销、JwtAuthGuard 与 @CurrentUser()
│   │   ├── admin/                     # 管理员权限、概览、用户与分享治理、日志、依赖检查与功能开关
│   │   ├── resumes/                   # 稿件 CRUD、乐观锁、认领、副本、软删除与私人备份
│   │   ├── share/                     # 只读公开分享读取与防抓取响应头
│   │   ├── uploads/                   # 头像图片校验、WebP 压缩与 MinIO S3 读写
│   │   ├── imports/                   # DOC/DOCX/PDF/TXT/Markdown 正文提取导入
│   │   └── exports/                   # Playwright Chromium 打印、PDF/PNG/DOCX 成品导出
│   └── generated/                     # 构建生成的类型与 Prisma Client，不入库
├── tests/                             # 虚构样例、文件测试和 HTTP 集成测试
└── Dockerfile
```

所有持久化操作使用 Prisma ORM，严禁手写原始 SQL。空库显式初始化，已有库先比对结构。认领事务同时写稿件和回执，保存和删除按所有者、稿件、软删除状态和并发条件做原子更新。管理写入在同一事务内复核权限、校验目标状态并追加 `admin_events`。`platform_settings` 以版本控制并发修改，注册、分享和导出由业务服务执行开关校验。Redis 保存一次性授权状态、频次和撤销记录。导出复用单一 Chromium 实例，限制并发与等待队列。

## 4. 当前服务架构设计

Docker Compose **仅编排业务容器**，**PostgreSQL、Redis 与 MinIO 直接复用已有服务**。业务服务镜像统一基于 `node:24-bookworm-slim`、`pnpm@12.4.2`（BuildKit 共享 store 缓存，支持通过 `.env` 的 `NPM_REGISTRY` 参数加速依赖拉取）与非 root `node` 用户运行，统一使用 `docker compose up -d --build --remove-orphans --wait` 部署与重启：

| 服务名 | 运行方式 | 宿主机端口 | 职责 |
| --- | --- | --- | --- |
| `cvory-frontend` | Docker Compose（`./frontend/Dockerfile`） | `4399` | Next.js 产品应用、实时预览、只读分享页与 `/print/:id` 纯净打印页 |
| `cvory-backend` | Docker Compose（`./backend/Dockerfile`） | `4400` | NestJS REST API（`/api/*`）、OpenAPI（`/api/openapi.json`）与 Playwright PDF 导出服务 |
| `cvory-workspace` | Docker Compose（`./workspace/Dockerfile`） | `4401` | 独立 Fumadocs 项目知识库 |
| `cvory-agent` | 可选的 agent profile | 仅内网 3002 | Fastify 接收有签名的任务，管理策略、幂等、状态与撤回 |
| `cvory-agent-worker` | 与 Agent API 共用镜像 | 无 HTTP 端口 | 领取任务，向主后端核验授权，由 Pi 执行本次请求 |
| PostgreSQL | **复用宿主机已有服务** | `5432` | 存储用户、简历元数据、JSONB 文档内容、乐观锁版本号、认领回执、分享 Token、平台日志与功能开关 |
| Redis | **复用宿主机已有服务** | `6379` | 存储授权状态、IP 限频与 JWT 登出黑名单 |
| MinIO（S3 API） | **复用宿主机已有服务** | 本机 API 默认 9000 | 存储经过 sharp 压缩校验的用户简历头像 |
| Kafka | **复用宿主机已有服务** | 本机 9092，容器连接 19093 | 异步接收渲染指标 |
| GitHub、Google | 外部授权服务 | HTTPS | 授权码交换与已验证主邮箱 |

```mermaid
flowchart TB
  Client["用户浏览器（桌面 / 手机）"]

  subgraph Compose["Docker Compose 业务容器"]
    FE["cvory-frontend · Next.js :3000（宿主机 :4399）"]
    BE["cvory-backend · NestJS + Playwright :3001（宿主机 :4400）"]
    WS["cvory-workspace · 知识库 :3000（宿主机 :4401）"]
    AA["cvory-agent · Fastify :3002"]
    AW["cvory-agent-worker · Pi"]
  end

  subgraph HostInfra["复用已有基础服务（host.docker.internal / 外部云）"]
    PG[("PostgreSQL :5432 (JSONB)")]
    RD[("Redis :6379")]
    MQ[("Kafka :19093")]
    S3[("MinIO（S3 API）")]
    APG[("独立 Agent 数据库")]
    Model["显式配置的模型端点"]
  end

  OAuth["GitHub / Google"]

  Client -->|页面与 0ms 实时预览| FE
  Client -->|Axios REST + Bearer JWT| BE
  BE -->|Playwright 打开 /print/render 生成 A4 PDF| FE
  BE <--> PG
  BE <--> RD
  BE -->|渲染指标| MQ
  BE -->|AWS SDK 上传头像| S3
  BE -->|授权码交换| OAuth
  BE -->|经用户确认的请求| AA
  AA <--> APG
  AW <--> APG
  AW -->|核验授权| BE
  AW --> Model
```


### 求职准备与辅助

[悬浮助手](frontend/README.md#悬浮助手)统一复用 `AssistantLauncher`，移动位置与页面操作分开维护。页面提供可用入口，编辑器复用章节、试填、排版、保存及撤销命令。模型只能给出已声明的动作或文字建议。任意页面脚本、选择器和链接均不作为命令参数。确认改写时只替换当前选段，求职准备页的岗位改稿仍限定独立副本。

网页只访问主后端的 `/api/career` 和 `/api/agent`。主库管理版本、账号授权和可选的历史材料。Agent 库独立管理任务、临时密文、事件、用量和 Worker 心跳。每次推理由 Pi 独立管理会话。服务层不实现推理循环、提示词路由或工具调度。模型不得直接改稿或投递。首版导入与导出不依赖模型。配置和验证见[Agent 服务说明](agent/README.md)。

求职准备在「方向」和「经历与岗位」复用同一套筛选规则。纯函数由 `backend/src/modules/career/boss/matching.ts` 维护，在 `frontend` 运行 `pnpm rules:gen` 更新浏览器版本。`/api/career/boss` 的授权、同步、岗位版本、执行和独立回执归主后端。账号授权与渠道许可共同决定允许的动作。Kafka 只携带发件箱通知编号。复制、下载和本人补记不产生平台确认。[使用方式](frontend/README.md#岗位筛选与投递清单) · [配置与恢复](backend/README.md#boss-直聘渠道)

## SaaS 首页与搜索可见性

首页优先呈现创作入口。公开正文提供文件导入、模板比较、简历写法和找回本机稿的操作说明。`/guides/[slug]` 解释导入限制、应届项目写法与一页排版，包含例子和对应操作。首页、指南与模板详情的标题、正文、规范网址和导航链接随服务端 HTML 返回，模板预览使用虚构示例稿。

SEO 与生成式搜索使用同一份公开内容。首页输出 WebSite、WebApplication 与页面问答，模板详情及指南输出面包屑。`/sitemap.xml` 仅枚举首页、十二个模板和三篇指南，`/llms.txt` 从相同资料生成说明与链接。账号、管理、授权回调、稿件、快照、分享口令与内部知识库均在公共目录之外。私人页面与分享 API 发送禁止索引指令，服务端另行验证访问权限。

本地无需域名，回环地址默认禁止索引。正式服务启用 `SITE_URL` 后再验证公网收录。验收覆盖禁用 JavaScript 的访问、手机布局、未知模板 404、规范网址、分享图及私人路由的抓取指令。[前端运行配置](frontend/README.md) · [Google 搜索的 AI 功能](https://developers.google.com/search/docs/appearance/ai-features) · [禁止索引指令](https://developers.google.com/search/docs/crawling-indexing/block-indexing)

## 异步消息与保存边界

异步消息使用 Kafka。后端默认发布并消费渲染指标，Redis 按小时聚合，下载仍在当前 HTTP 请求中返回文件，简历同步以数据库写入回执为准。配置、消息字段与故障处理见[后端运行说明](backend/README.md#kafka-与导出验证)。

本机更新须提供读取时的目标稿件，创建时仅允许插入新 ID。支持 Web Locks 的环境中，所有本机稿件变更通过 withDraftWrite 获取同一把集合锁，再读取、校验和写回。禁止持有集合锁等待网络。云端同步按稿件 ID 单独排队。缺少 Web Locks 时仍执行快照和服务端并发检查，无法保证跨页互斥。

重命名和删除基于列表快照核对目标。云端删除必须提交并发条件，缺失或非法返回 422，过期返回 409。删除与关闭分享在同一数据库更新中完成。参见[稿件一致性与服务治理](workspace/content/design/06-稿件一致性与服务治理.md)。
