# CVory · 简序项目结构与服务设计规范

本文档定义简序（CVory）仓库的目录组织规范、`frontend/` 与 `backend/` 的模块划分约定，以及当前 Docker Compose 容器化服务的整体设计。上游产品与技术依据见 [技术选型与系统架构设计](workspace/content/design/02-技术选型与系统架构设计.md) 与 [在线简历制作执行计划](workspace/content/plan/01-在线简历制作执行计划.md)。

## 1. 仓库顶层结构

仓库采用**平级独立目录**组织，产品前端、产品后端与项目知识库各自独立管理依赖与构建，避免交叉耦合：

```text
/
├── frontend/            # 产品前端（Next.js + shadcn/ui Radix + Tailwind CSS + Axios + @umijs/openapi + Tiptap）
├── backend/             # 产品后端（Python FastAPI + uv + SQLAlchemy 2.0 + Pydantic v2 + Redis + S3 + Playwright）
├── workspace/           # 项目知识库（Fumadocs，独立构建与运行）
├── docker-compose.yml   # 编排简序前端、后端与知识库
├── CONTRIBUTING.md      # 协作流程、提交规范与验证命令
├── LICENSE              # MIT 开源协议
├── PROJECT.md           # 本文档：目录规范与服务架构设计
├── BACKLOG.md           # 产品工作项实施状态
└── README.md            # 仓库入口说明
```

**跨端协同原则**：
- **REST 契约单一来源**：由 `backend/`（FastAPI + Pydantic v2）自动暴露 OpenAPI JSON（`/api/openapi.json`），`frontend/` 使用 `@umijs/openapi` 自动生成请求函数与 TypeScript 类型。
- **单一现行数据契约与零历史包袱（NFR-CV-03 / SRC-CV-10）**：不做任何向后兼容，**不保留历史数据库迁移文件**（无 Alembic 迁移目录）；`frontend/` 与 `backend/` 严格校验现行契约版本号（`contract_version == 1`），拒绝不受支持的格式写入。
- **代码与设计规范**：`frontend/` 遵循 **Vercel 设计规范**（视觉、无障碍交互与 React / Next.js 工程最佳实践，配 Prettier + ESLint）；`backend/` 遵循 **Google Python Style Guide**（配 `ruff` + `pyright`）。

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
│   │   ├── page.tsx           # `/` 模板页（三款免费极简纸样对比、放大预览、使用模板）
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
│   │           └── page.tsx   # `/print/:id` 纯净 A4 打印路由（供后端 Playwright 100% 像素级同源导出 PDF）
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
├── openapi.config.ts          # @umijs/openapi 生成配置（指向 http://127.0.0.1:3001/api/openapi.json）
├── components.json            # shadcn/ui Radix 配置
├── next.config.ts             # Next.js 配置（standalone 输出）
├── Dockerfile
└── package.json
```

### 前端工程约定
1. **一套模板驱动预览与导出**：`components/preview/` 为唯一纸面真相源，编辑实时预览、只读分享页与后端 Playwright 打印页完全复用同一套 React/Tailwind 组件，PDF 由这份 A4 纸面打印，PNG 从 PDF 逐页生成，Word 从纸面转换为可编辑的文档元素。三种成品共用字段顺序、显隐、头像和样式来源。
2. **Vercel 设计与工程规范**：页面布局与无障碍交互参考 Vercel。产品控件执行下方「产品界面组件规范」。
3. **接口生成目录只读**：`src/api/` 直接维护在 `src/` 下（不额外套 `services/` 目录），仅由 `pnpm openapi:gen` 根据后端 Swagger/OpenAPI（`/api/openapi.json`）自动生成；Axios 统一封装与 JWT 续期、错误处理收口在 `src/lib/request.ts`。
4. **提交与验收**遵循仓库统一的[贡献指南](CONTRIBUTING.md)。

### 产品界面组件规范

公共顶栏使用 Radix `NavigationMenu`。模板与稿件入口用 `NavigationMenuLink asChild` 组合 Next.js Link。访客从「登录」进入验证码卡片，已登录用户从头像菜单进入「我的账号」或退出。编辑器内的同步与分享复用同一份验证码表单。[导航组件](https://ui.shadcn.com/docs/components/radix/navigation-menu) · [官方登录卡片](https://ui.shadcn.com/blocks/login#login-03)

外观由根布局的 `next-themes` 管理。浅色、深色与跟随系统保存在当前浏览器，公共顶栏和编辑器「更多」复用单选菜单。A4 纸张、正文和稿件主题色由模板控制。[Next.js 主题切换](https://ui.shadcn.com/docs/dark-mode/next)

产品界面采用 `frontend/components.json` 中的 **shadcn/ui Radix Nova、Neutral、Lucide**。浅色与深色主题由 `src/app/globals.css` 的预设语义变量提供。Vercel 首页用于参考信息层级、网格、留白和响应式布局。[shadcn/ui 主题](https://ui.shadcn.com/docs/theming) · [Vercel 界面指南](https://vercel.com/design/guidelines)

- 基础组件统一从 `@/components/ui` 对应文件导入。在 `frontend/` 使用 shadcn CLI 安装或更新，审阅 registry 差异后按仓库 Prettier 格式化。组件内的默认颜色、字阶、边框、圆角、内边距、悬停、焦点、禁用与校验状态遵循预设。业务页面通过官方 `variant`、`size` 和状态属性选择外观，`className` 用于位置、列宽、排列、滚动及响应式布局。
- 界面文案以字段名、动作和结果为主。格式限制在文件选择处说明一次，保留分享范围、覆盖和删除的后果以及可执行的错误提示。
- 纸面联系方式与求职字段使用对应的 Lucide 图标，保留字段值及有效链接。隐藏或空字段连同图标一起省略。
- 主操作、导航与业务菜单项使用清楚的文字。更多操作、展开、拖动和富文本等紧凑操作使用与动作对应的 Lucide 图标，配可访问名称和桌面提示。同一动作在各处使用同一图标，隐藏字段用 `EyeOff`，移除头像用 `Trash2`，更多操作用 `Ellipsis`。处理中的操作用文字反馈，下拉箭头、选中标记和颜色样本保留其控件语义。
- 浏览页共用 `BasicLayout` 和 `PageHeader`，工作台共用 `EditorLayout`。复合业务组件组合官方 primitives。模板库与工作台共用 `TemplateGallery`，用官方 `ItemGroup`、`Item`、`ItemHeader`、`ItemContent` 和 `ItemActions` 组合纸样、说明与操作。独立详情 `/templates/[id]` 返回来源页面的原卡。屏幕纸样用 `PaperPreview` 等比缩放 `ResumePaper`。
- 「已创建的简历」共用一套 `ResumeCard`，组合原生 Card、Item 与 Button。封面使用本稿的 `PaperPreview`，按模板呈现可见照片、正文与个人排版。封面与标题分别链接到编辑器。标题下方显示模板、保存状态与更新时间，底部提供有可访问名称的操作图标。桌面左栏按最近编辑时间纵向排卡，右侧约占三分之二，提供并排纸样及导入页签。手机先展示稿件，可用「新建简历」定位选款区。[Radix Card](https://ui.shadcn.com/docs/components/radix/card) · [Radix Item](https://ui.shadcn.com/docs/components/radix/item)
- 表单组合 `Field`、`FieldLabel`、`Input`、`Textarea`、`Select`、`Switch` 与 `FieldError`。错误通过 `aria-invalid`、`aria-describedby` 关联。选项切换用 `ToggleGroup`，格式开关用 `Toggle`，富文本输入区组合 `InputGroup` 与 Tiptap。对话、确认、侧栏和视图切换分别用 `Dialog`、`AlertDialog`、`Sheet`、`Tabs`。反馈使用 `Badge`、`Alert`、`Empty`、`Skeleton`、`Spinner`。
- 首页、模板详情和编辑器用标题、留白与中性底色划分区域。预览采用浅灰画布与带轻阴影的白纸，页面外壳、工具栏和分栏采用无边框布局。输入框、选择器、富文本输入组和表格保留 Radix Nova 的默认边框与状态。
- 编辑器两端共用一份字段与操作实现。先填写姓名、电话、邮箱，再设置头像和已选个人资料。「求职意向」集中提供当前状态、职位名称和期望工作地。「其他信息」提供学历、网站及按需增减的字段。隐藏保留私稿原值，公开分享响应和导出文件只携带可见内容。桌面从 1280px 起显示章节、填写和纸面三栏，桌面侧栏直接启停模块，手机「管理章节」复用同一份清单。手机顶栏首行提供返回、稿名和下载，次行提供保存状态、同步、分享、排版和更多操作。
- 管理章节与经历条目复用 `SortableList`。两端支持拖拽、键盘及上移／下移，确认移动后按稳定 ID 更新当前稿的顺序，预览与 Markdown 读取同一份数据。
- 「我的简历」按账号合并远端摘要与本机缓存。摘要中的头像遵循本稿可见设置。登录及退出后重新核对稿件归属；缺失或无权访问的稿件在编辑入口显示状态和返回操作。
- 「我的简历」提供「导入简历」。文件发送至简序服务提取正文，成功后新建经典单栏本机稿。每张稿件卡另提供私人 JSON 导出。[支持格式与限制](workspace/content/requirement/08-在线制作与Word边界.md)
- 稿件卡、编辑器与有效分享页复用 `ResumeExportButton`。稿件卡的下载图标直接打开格式菜单。编辑器和分享页使用 shadcn ButtonGroup 和 DropdownMenu。主按钮直接下载 PDF，下拉项依次提供 PDF、可编辑 Word 与 PNG。多页 PNG 作为一个 ZIP 下载。
- 桌面纸面上方提供字体、字号、行距与主题色四个直接控件。手机通过「排版」打开同一组控件。每项支持跟随模板，用户修改写入本稿的 `content.style_overrides`。富文本和照片使用共享纸面组件，预览、分享与 PDF 读取同一份稿件。照片属于个人稿，图框尺寸、形状与默认侧别由模板预设统一维护。手动对齐和隐藏随稿保留。空稿的照片栏收起，示例照仅用于公开模板纸样。[三款模板照片规格](workspace/content/design/01-在线简历制作设计.md#模板与个人排版)
- 评审核对桌面和手机、键盘操作、弹层回焦、字段标签与错误。Figma 在组件页维护母版，页面复用实例。组件更新时以项目预设的 registry 实现为准，同时核对设计稿。A4 文档由 `ResumePaper` 及模板预设统一控制，字号、页边距和主题色随当前稿件，编辑预览、分享和打印共用同一实现。编辑时默认显示到正文末尾，小于 640px 时正文按屏宽换行；「整页预览」恢复 A4 行宽和纸高。

---

## 3. `backend/` 目录设计规范

技术栈：`Python 3.12+` + `uv` + `FastAPI` + `SQLAlchemy 2.0 (asyncpg / JSONB)` + `Pydantic v2` + `redis-py` + `aiosmtplib (网易 163 邮箱 SMTP)` + `boto3 (S3 兼容对象存储)` + `Pillow` + `Playwright (Chromium 浏览器池)` + `ruff` + `pyright` + `pytest`。

```text
backend/
├── app/
│   ├── main.py                # FastAPI 应用入口、lifespan（建表 + Redis + Playwright 浏览器池）、OpenAPI 路由
│   ├── core/
│   │   ├── config.py          # pydantic-settings 强类型环境变量配置
│   │   ├── contract.py        # 单一现行契约版本常量、模板白名单与简历 JSON 结构模型
│   │   ├── security.py        # 无状态 JWT Access/Refresh 签发与校验、OTP 哈希
│   │   └── logging.py         # 脱敏日志（严禁打印简历正文、验证码与真实邮箱）
│   ├── infra/
│   │   ├── database.py        # SQLAlchemy 2.0 async engine/session + 启动直接建表（无迁移文件）
│   │   ├── redis_client.py    # redis.asyncio 客户端封装
│   │   ├── mail.py            # aiosmtplib 网易 163 邮箱 SMTP 发信
│   │   ├── storage.py         # boto3 S3 兼容对象存储（阿里云 OSS / MinIO / R2）+ Pillow 头像压缩校验
│   │   ├── resume_import.py   # 从 Word、TXT、Markdown、PDF 提取正文
│   │   └── pdf_renderer.py    # Playwright 常驻 Chromium 浏览器池 + 并发信号量限流输出 A4 PDF
│   ├── models/                # SQLAlchemy 2.0 ORM 模型（User / Resume / ResumeClaim，无 migrations/）
│   ├── schemas/               # Pydantic v2 请求与响应 Schema（驱动 OpenAPI 3.1）
│   ├── api/
│   │   ├── deps.py            # FastAPI 依赖注入（CurrentUser JWT + Redis 黑名单校验、DB Session）
│   │   └── routes/
│   │       ├── health.py      # /api/health 与 /api/health/ready（PostgreSQL + Redis 探活）
│   │       ├── auth.py        # /api/auth/*（OTP 发送/校验、Refresh 轮换、登出拉黑、/me）
│   │       ├── resumes.py     # /api/resumes/*（多稿 CRUD、版本号乐观锁自动保存、幂等认领、复制、文件正文导入、私人 JSON 导出、分享开关）
│   │       ├── share.py       # /api/share/{token}（公开只读分享获取）
│   │       ├── uploads.py     # /api/uploads/avatar（Pillow 压缩校验 + S3 兼容存储上传）
│   │       └── export.py      # /api/resumes/{id}/export/{format} 与 /api/export/{format}（pdf、docx、png）
├── tests/                     # pytest + httpx 异步集成测试
├── pyproject.toml             # uv 依赖、ruff（Google Python 规范）、pyright 与 pytest 配置
├── Dockerfile                 # 基于 Python 3.12 + uv + Playwright Chromium
└── .env.example
```

### 后端工程约定
1. **Google Python Style Guide**：严格遵循 Google Python 风格，使用 `ruff check` / `ruff format` 与 `pyright` 做静态检查，所有路由、服务与依赖均须完整类型标注。
2. **纯 ORM 访问与无迁移文件**：所有数据库读写统一使用 **SQLAlchemy 2.0 Async ORM**（`Mapped` / `select()` / `AsyncSession`），**严禁手写原始 SQL（如 `text()` 拼接）**；不创建 `alembic/` 迁移目录，`app/models/` 为唯一真相源，启动按现行模型直接建表。
3. **强并发与安全防护**：
   - OTP 验证码加盐哈希落 Redis，同时限制邮箱冷却（60s）、邮箱每小时上限与 IP 每小时上限，5 次验证失败即作废；
   - 简历保存携带 `version` 乐观锁，避免多设备旧标签静默覆盖新内容；
   - Playwright 渲染通过 `asyncio.Semaphore` 限制并发页面数，复用单一常驻浏览器实例以严格控制内存。

---

## 4. 当前服务架构设计

Docker Compose **仅编排业务容器**，**PostgreSQL、Redis 与 S3 兼容对象存储（MinIO / 阿里云 OSS / R2）直接复用宿主机或外部已有服务**：

| 服务名 | 运行方式 | 宿主机端口 | 职责 |
| --- | --- | --- | --- |
| `cvory-frontend` | Docker Compose（`./frontend/Dockerfile`） | `4399` | Next.js 产品应用、实时预览、只读分享页与 `/print/:id` 纯净打印页 |
| `cvory-backend` | Docker Compose（`./backend/Dockerfile`） | `4400` | Python FastAPI REST API（`/api/*`）、OpenAPI（`/api/openapi.json`）与 Playwright PDF 导出服务 |
| `cvory-workspace` | Docker Compose（`./workspace/Dockerfile`） | `4401` | 独立 Fumadocs 项目知识库 |
| PostgreSQL | **复用宿主机已有服务** | `5432` | 存储用户、简历元数据、JSONB 文档内容、乐观锁版本号、认领幂等表与分享 Token |
| Redis | **复用宿主机已有服务** | `6379` | 存储 OTP 哈希、邮箱/IP 双维度限频与 JWT 登出黑名单 |
| S3 兼容对象存储 | **复用宿主机 MinIO 或外部 OSS / R2** | 环境变量配置 | 存储经过 Pillow 压缩校验的用户简历头像 |
| 网易 163 邮箱 SMTP | 外部邮件服务 | `smtp.163.com:465` (SSL) | 发送登录验证码邮件（授权码经环境变量注入） |

```mermaid
flowchart TB
  Client["用户浏览器（桌面 / 手机）"]

  subgraph Compose["Docker Compose 业务容器"]
    FE["cvory-frontend · Next.js :3000（宿主机 :4399）"]
    BE["cvory-backend · Python FastAPI + Playwright :3001（宿主机 :4400）"]
    WS["cvory-workspace · 知识库 :3000（宿主机 :4401）"]
  end

  subgraph HostInfra["复用已有基础服务（host.docker.internal / 外部云）"]
    PG[("PostgreSQL :5432 (JSONB)")]
    RD[("Redis :6379")]
    S3[("S3 兼容存储（MinIO / 阿里云 OSS / R2）")]
  end

  SMTP["网易 163 邮箱 SMTP (smtp.163.com:465 SSL)"]

  Client -->|页面与 0ms 实时预览| FE
  Client -->|Axios REST + Bearer JWT| BE
  BE -->|Playwright 打开 /print/:id 生成 A4 PDF| FE
  BE <--> PG
  BE <--> RD
  BE -->|boto3 上传头像| S3
  BE -->|aiosmtplib 发送 OTP| SMTP
```


## SaaS 首页与搜索可见性

首页提供挑选模板、导入旧简历和返回本机稿的入口。桌面和手机共用三款公开模板、产品说明和问答。首页及模板详情的标题、正文、规范网址和导航链接随服务端 HTML 返回。模板预览使用虚构示例稿。

SEO 和生成式搜索使用同一份公开内容。首页输出 WebSite、WebApplication 与可见问答的结构化数据，模板详情输出面包屑。通过 `/sitemap.xml` 枚举这四个页面，`/llms.txt` 提供可引用的说明和详情链接。个人稿件、快照、分享口令与内部知识库均在公开目录之外。分享页和分享 API 都发送禁止索引指令，访问权限仍由服务端独立校验。

本地无需域名，回环地址默认禁止索引。正式服务启用 `SITE_URL` 后再验证公网收录。验收覆盖禁用 JavaScript 的访问、手机布局、未知模板 404、规范网址、分享图及私人路由的抓取指令。[前端运行配置](frontend/README.md) · [Google 搜索的 AI 功能](https://developers.google.com/search/docs/appearance/ai-features) · [禁止索引指令](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
