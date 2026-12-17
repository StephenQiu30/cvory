# CVory · 简序项目结构与服务设计规范

本文档定义简序（CVory）仓库的目录组织规范、`frontend/` 与 `backend/` 的模块划分约定，以及当前 Docker Compose 容器化服务的整体设计。上游产品与技术依据见 [技术选型与系统架构设计](workspace/content/design/02-技术选型与系统架构设计.md) 与 [在线简历制作执行计划](workspace/content/plan/01-在线简历制作执行计划.md)。

后端采用 NestJS + TypeScript + Prisma ORM，数据库使用 PostgreSQL，对象存储复用现有 MinIO。[运行与联验](backend/README.md) · [服务验收与恢复](workspace/content/plan/02-后端服务验收.md)

## 1. 仓库顶层结构

仓库采用**平级独立目录**组织，产品前端、产品后端与项目知识库各自独立管理依赖与构建，避免交叉耦合：

```text
/
├── frontend/            # 产品前端（Next.js + shadcn/ui Radix + Tailwind CSS + Axios + @umijs/openapi + Tiptap）
├── backend/             # 产品后端（NestJS + Prisma + Redis + MinIO + Playwright）
├── workspace/           # 项目知识库（Fumadocs，独立构建与运行）
├── docker-compose.yml   # 编排简序前端、后端与知识库
├── CONTRIBUTING.md      # 协作流程、提交规范与验证命令
├── LICENSE              # MIT 开源协议
├── PROJECT.md           # 本文档：目录规范与服务架构设计
├── BACKLOG.md           # 产品工作项实施状态
└── README.md            # 仓库入口说明
```

**跨端协同原则**：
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
│   │   ├── page.tsx           # `/` 模板页（八款免费极简纸样对比、放大预览、使用模板）
│   │   ├── login/             # 邮箱发码、验证与返回来源页
│   │   ├── account/           # 当前登录账号与稿件管理入口
│   │   ├── resumes/
│   │   │   └── page.tsx       # `/resumes` 我的简历（本机草稿与账号稿管理、模板选用、Markdown 速写、文件/粘贴导入预览、私人 JSON 导出）
│   │   ├── templates/
│   │   │   └── [id]/
│   │   │       └── page.tsx   # `/templates/:id` 模板纸样详情页（实时试色、字体与间距试排，带入配置新建草稿）
│   │   ├── resume/
│   │   │   └── [id]/
│   │   │       └── page.tsx   # `/resume/:id` 自定义编辑器（左栏模块开关/自定义模块、中栏表单与 Markdown 双模切换/STAR 例句参考、右栏 A4 分页感知预览与智能一页）
│   │   ├── share/
│   │   │   └── [token]/
│   │   │       └── page.tsx   # `/share/:token` 在线只读分享页
│   │   └── print/
│   │       └── [id]/
│   │           └── page.tsx   # `/print/:id` 纯净 A4 打印路由（本地预览，服务端打印使用 /print/render）
│   ├── components/
│   │   ├── ui/                # shadcn/ui (Radix Primitives) 基础组件，严禁混入业务逻辑
│   │   ├── editor/            # 模块管理栏、结构化表单、头像上传裁剪、Tiptap 富文本、Markdown 互转、排版与 STAR 例句辅助
│   │   ├── preview/           # 唯一纸面模板组件与 A4 分页/智能一页容器（同时服务实时预览、分享页与 Playwright 打印页）
│   │   ├── templates/         # 无边框纸样网格与筛选、模板试色详情页、Markdown 速写、多稿管理列表与导入预览
│   │   └── auth/              # 邮箱验证表单、账号菜单与游客单稿认领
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

公共顶栏使用 Radix `NavigationMenu`。模板与稿件入口用 `NavigationMenuLink asChild` 组合 Next.js Link。访客点击「登录」原地打开登录验证码弹窗（`EmailAuthDialog`），已登录用户从头像菜单进入「我的账号」或退出。编辑器内的同步、分享与我的账号未登录态复用同一份登录弹窗。[导航组件](https://ui.shadcn.com/docs/components/radix/navigation-menu) · [官方弹窗](https://ui.shadcn.com/docs/components/radix/dialog)

外观由根布局的 `next-themes` 管理。浅色、深色与跟随系统保存在当前浏览器，公共顶栏和编辑器「更多」复用单选菜单。A4 纸张、正文和稿件主题色由模板控制。[Next.js 主题切换](https://ui.shadcn.com/docs/dark-mode/next)

产品界面采用 `frontend/components.json` 中的 **shadcn/ui Radix Nova、Neutral、Lucide**。浅色与深色主题由 `src/app/globals.css` 的预设语义变量提供。Vercel 首页用于参考信息层级、网格、留白和响应式布局。[shadcn/ui 主题](https://ui.shadcn.com/docs/theming) · [Vercel 界面指南](https://vercel.com/design/guidelines)

- 基础组件统一从 `@/components/ui` 对应文件导入。在 `frontend/` 使用 shadcn CLI 安装或更新，审阅 registry 差异后按仓库 Prettier 格式化。组件内的默认颜色、字阶、边框、圆角、内边距、悬停、焦点、禁用与校验状态遵循官方 `radix-nova` 原生预设，不在 `globals.css` 中添加覆盖 `[data-slot=*]` 或自定义网格/布局类的非必要产品 UI CSS（`globals.css` 仅保留官方主题变量、`@layer base` 与 A4 纸面渲染 `.resume-paper` 规则）。业务页面优先使用官方 `variant`、`size` 与原生组件组合，`className` 仅用于位置、列宽、排列、滚动及响应式布局。
- 界面文案以字段名、动作和结果为主。格式限制在文件选择处说明一次，保留分享范围、覆盖和删除的后果以及可执行的错误提示。
- 纸面联系方式与求职字段使用对应的 Lucide 图标，保留字段值及有效链接。隐藏或空字段连同图标一起省略。
- 主操作、导航与业务菜单项使用清楚的文字。更多操作、展开、拖动和富文本等紧凑操作使用与动作对应的 Lucide 图标，配可访问名称和桌面提示。同一动作在各处使用同一图标，隐藏字段用 `EyeOff`，移除头像用 `Trash2`，更多操作用 `Ellipsis`。处理中的操作用文字反馈，下拉箭头、选中标记和颜色样本保留其控件语义。
- 浏览页共用 `BasicLayout`，工作台共用 `EditorLayout`。复合业务组件组合官方 primitives。首页使用 `TemplateStudio` 与无边框 `ToggleGroup` 在点阵画布上切换并实时预览 A4 纸样。稿件页的 `TemplateGallery` 与 `ResumeCard` 均使用官方 `Card`（`CardHeader`、`CardTitle`、`CardDescription`、`CardAction`、`CardContent`、`CardFooter`）保持统一视觉体系。独立详情 `/templates/[id]` 返回来源页面的原卡。屏幕纸样用 `PaperPreview` 等比缩放 `ResumePaper`。
- 「已创建的简历」共用一套 `ResumeCard`，组合 CardHeader、CardAction、CardContent、CardFooter 与 DropdownMenu。封面使用本稿的 `PaperPreview`，按模板呈现可见照片、正文与个人排版。封面与标题分别链接到编辑器。卡片与列表均可搜索模板和稿名，显示模板、保存状态与更新时间。编辑、分享和下载直接可达，复制、改名、JSON 备份和删除从更多操作菜单进入。按最近编辑时间优先展示稿件，桌面宽屏最多三列，手机单列。下方提供模板、导入和 Markdown 速写，可用「新建简历」定位选款区。空态提供「新建空白简历」。[Radix Card](https://ui.shadcn.com/docs/components/radix/card) · [Radix Item](https://ui.shadcn.com/docs/components/radix/item)
- 表单组合 `FieldGroup`、`Field`、`FieldSet`、`FieldLegend`、`FieldLabel`、`Input`、`Textarea`、`Select`、`Switch` 与 `FieldError`。校验状态同时标注 `Field` 的 `data-invalid` 与控件的 `aria-invalid`/`aria-describedby`。选项切换用 `ToggleGroup`，格式开关用 `Toggle`，折叠参考用 `Collapsible` + `ItemGroup`，带动作的输入框及富文本输入区组合 `InputGroup`。对话、确认、侧栏和视图切换分别用 `Dialog`（取消使用 `DialogClose` + `variant="outline"`）、`AlertDialog`、`Sheet`（底部操作使用 `SheetFooter` + `SheetClose`）、`Tabs`。反馈与分隔使用 `Badge`、`Alert`、`Empty`（操作放在 `EmptyContent`）、`Separator`、`Skeleton`、`Spinner`。
- 浏览页顶栏、底栏与编辑器分栏直接遵循 shadcn/ui 原生边框（`border-b`/`border-t`/`border-r`/`border-l`）、`Card` 表面与 `bg-muted/50` 语义画布，不叠加额外的自定义透明度、硬编码像素尺寸或手写伪卡片容器。输入框、选择器、富文本输入组和表格保留 Radix Nova 的默认边框与状态。
- 编辑器两端共用一份字段与操作实现。先填写姓名、电话、邮箱，再设置头像和已选个人资料。「求职意向」集中提供当前状态、职位名称和期望工作地。「其他信息」提供学历、网站及按需增减的字段。隐藏保留私稿原值，公开分享响应和导出文件只携带可见内容。从 1024px 起使用可独立滚动的模块栏、填写区和 A4 预览。1280px 以下默认收起模块栏。章节标题提供排序、重命名、隐藏及折叠，桌面侧栏直接启停模块，手机「管理章节」复用同一份清单。手机顶栏首行提供返回、稿名和下载，次行提供保存状态、同步、分享、排版和更多操作。
- 管理章节与经历条目复用 `SortableList`。两端支持拖拽、键盘及上移／下移，确认移动后按稳定 ID 更新当前稿的顺序，预览与 Markdown 读取同一份数据。
- 「我的简历」按账号合并远端摘要与本机缓存。摘要中的头像遵循本稿可见设置。登录及退出后重新核对稿件归属；缺失或无权访问的稿件在编辑入口显示状态和返回操作。
- 「我的简历」提供「导入简历」。文件发送至简序服务提取正文，确认后按所选模板新建本机稿。每张稿件卡另提供私人 JSON 导出。[支持格式与限制](workspace/content/requirement/08-在线制作与Word边界.md)
- 稿件卡、编辑器与有效分享页复用 `ResumeExportButton`。稿件卡的下载图标直接打开格式菜单。编辑器和分享页使用 shadcn ButtonGroup 和 DropdownMenu。主按钮直接下载 PDF，下拉项依次提供 PDF、可编辑 Word 与 PNG。多页 PNG 作为一个 ZIP 下载。
- 桌面纸面上方提供字体、字号、行距与主题色四个直接控件。手机通过「排版」打开同一组控件。每项支持跟随模板，用户修改写入本稿的 `content.style_overrides`。富文本和照片使用共享纸面组件，预览、分享与 PDF 读取同一份稿件。照片属于个人稿，图框尺寸、形状与默认侧别由模板预设统一维护。手动对齐和隐藏随稿保留。空稿的照片栏收起，示例照仅用于公开模板纸样。[八款模板照片规格](workspace/content/design/01-在线简历制作设计.md#模板与个人排版)
- 评审核对桌面和手机、键盘操作、弹层回焦、字段标签与错误。Figma 在组件页维护母版，页面复用实例。组件更新时以项目预设的 registry 实现为准，同时核对设计稿。A4 文档由 `ResumePaper` 及模板预设统一控制，字号、页边距和主题色随当前稿件，编辑预览、分享和打印共用同一实现。编辑时默认显示到正文末尾，小于 640px 时正文按屏宽换行；「整页预览」恢复 A4 行宽和纸高。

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
│   │   ├── cache/                     # RedisService 与缓存生命周期
│   │   └── mail/                      # MailService（SMTP 验证码发信）
│   ├── modules/                       # 按业务边界自治划分的七大领域模块（每模块以 index.ts 暴露门面）
│   │   ├── health/                    # 存活/就绪探针、OpenAPI JSON 与 ReDoc
│   │   ├── auth/                      # 邮箱验证码、JWT 轮换/撤销、JwtAuthGuard 与 @CurrentUser()
│   │   ├── resumes/                   # 稿件 CRUD、乐观锁、认领、副本、软删除与私人备份
│   │   ├── share/                     # 只读公开分享读取与防抓取响应头
│   │   ├── uploads/                   # 头像图片校验、WebP 压缩与 MinIO S3 读写
│   │   ├── imports/                   # DOC/DOCX/PDF/TXT/Markdown 正文提取导入
│   │   └── exports/                   # Playwright Chromium 打印、PDF/PNG/DOCX 成品导出
│   └── generated/                     # 构建生成的类型与 Prisma Client，不入库
├── tests/                             # 虚构样例、文件测试和 HTTP 集成测试
└── Dockerfile
```

所有持久化操作使用 Prisma ORM，严禁手写原始 SQL。空库显式初始化，已有库先比对结构。认领事务同时写稿件和回执，保存按所有者、稿件、软删除状态和版本做原子更新。Redis 保存验证码摘要、频次和撤销记录。导出复用单一 Chromium 实例，限制并发与等待队列。

## 4. 当前服务架构设计

Docker Compose **仅编排业务容器**，**PostgreSQL、Redis 与 MinIO 直接复用已有服务**。三份服务镜像统一基于 `node:24-bookworm-slim`、`pnpm@12.4.2`（BuildKit 共享 store 缓存，支持通过 `.env` 的 `NPM_REGISTRY` 参数加速依赖拉取）与非 root `node` 用户运行，统一使用 `docker compose up -d --build --remove-orphans --wait` 部署与重启：

| 服务名 | 运行方式 | 宿主机端口 | 职责 |
| --- | --- | --- | --- |
| `cvory-frontend` | Docker Compose（`./frontend/Dockerfile`） | `4399` | Next.js 产品应用、实时预览、只读分享页与 `/print/:id` 纯净打印页 |
| `cvory-backend` | Docker Compose（`./backend/Dockerfile`） | `4400` | NestJS REST API（`/api/*`）、OpenAPI（`/api/openapi.json`）与 Playwright PDF 导出服务 |
| `cvory-workspace` | Docker Compose（`./workspace/Dockerfile`） | `4401` | 独立 Fumadocs 项目知识库 |
| PostgreSQL | **复用宿主机已有服务** | `5432` | 存储用户、简历元数据、JSONB 文档内容、乐观锁版本号、认领幂等表与分享 Token |
| Redis | **复用宿主机已有服务** | `6379` | 存储 OTP 哈希、邮箱/IP 双维度限频与 JWT 登出黑名单 |
| MinIO（S3 API） | **复用宿主机已有服务** | 本机 API 默认 9000 | 存储经过 sharp 压缩校验的用户简历头像 |
| 网易 163 邮箱 SMTP | 外部邮件服务 | `smtp.163.com:465` (SSL) | 发送登录验证码邮件（授权码经环境变量注入） |

```mermaid
flowchart TB
  Client["用户浏览器（桌面 / 手机）"]

  subgraph Compose["Docker Compose 业务容器"]
    FE["cvory-frontend · Next.js :3000（宿主机 :4399）"]
    BE["cvory-backend · NestJS + Playwright :3001（宿主机 :4400）"]
    WS["cvory-workspace · 知识库 :3000（宿主机 :4401）"]
  end

  subgraph HostInfra["复用已有基础服务（host.docker.internal / 外部云）"]
    PG[("PostgreSQL :5432 (JSONB)")]
    RD[("Redis :6379")]
    S3[("MinIO（S3 API）")]
  end

  SMTP["网易 163 邮箱 SMTP (smtp.163.com:465 SSL)"]

  Client -->|页面与 0ms 实时预览| FE
  Client -->|Axios REST + Bearer JWT| BE
  BE -->|Playwright 打开 /print/render 生成 A4 PDF| FE
  BE <--> PG
  BE <--> RD
  BE -->|AWS SDK 上传头像| S3
  BE -->|Nodemailer 发送 OTP| SMTP
```


## SaaS 首页与搜索可见性

首页提供挑选模板、导入旧简历和返回本机稿的入口。桌面和手机共用八款公开模板、产品说明和问答。首页及模板详情的标题、正文、规范网址和导航链接随服务端 HTML 返回。模板预览使用虚构示例稿。

SEO 和生成式搜索使用同一份公开内容。首页输出 WebSite、WebApplication 与可见问答的结构化数据，模板详情输出面包屑。通过 `/sitemap.xml` 枚举这四个页面，`/llms.txt` 提供可引用的说明和详情链接。个人稿件、快照、分享口令与内部知识库均在公开目录之外。分享页和分享 API 都发送禁止索引指令，访问权限仍由服务端独立校验。

本地无需域名，回环地址默认禁止索引。正式服务启用 `SITE_URL` 后再验证公网收录。验收覆盖禁用 JavaScript 的访问、手机布局、未知模板 404、规范网址、分享图及私人路由的抓取指令。[前端运行配置](frontend/README.md) · [Google 搜索的 AI 功能](https://developers.google.com/search/docs/appearance/ai-features) · [禁止索引指令](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
