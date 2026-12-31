# Agent 服务技术选型与架构设计

**计划 04 曾完成隔离联验。** 求职准备页和简历编辑器经主后端请求独立的 Agent API，Worker 通过 Pi 的原生会话调用获准模型。主后端掌握账号、授权、稿件写入和机会历史。Agent 只返回候选。模型停用时，用户仍可导入、编辑、保存和导出。[早期多 Agent 方案](08-简历多Agent协作设计.md)保留作讨论参考，当前由求职者直接指定任务，不固化角色、Skill 或自定义编排器。

[AI 功能边界](../requirement/07-AI功能边界.md)继续生效。模型调用和账号内机会留存默认关闭。开发环境使用本机 Ollama 管理的 `qwen3:1.7b`，测试资料均为虚构。外部供应商、价格、数据处理地区和生产保留政策另行确认。

[需求 15](../requirement/15-求职全旅程辅助需求.md) · [主设计 09](09-求职者全旅程与Agent产品设计.md) · [联验记录](../plan/04-求职全旅程辅助实施计划.md)

## 1. 设计目标、约束与对应规格

服务承担 FR-JS-10 至 13、BR-JS-01 至 03、NFR-JS-01、02、04、05 和 DR-JS-02 至 04 的授权、隔离与恢复要求。以一次明确授权作为执行边界。单次任务只处理方向、经历核对、岗位匹配、改写、开场白、面试、跟进、录用条件核对、编辑器页面指令识别或一次岗位共写中的一项。

## 2. 关键场景与流程

1. 求职者可手动粘贴，或选择本人已保存稿件的可见正文。片段定位包含章节与条目的位置和标识、段内文本序号。用户核实贡献、团队结果和公开范围。客户端发现未同步修改时停止保存和引用。
2. 预览时主后端重读指定版本与原句，遮盖邮箱、常见手机号码、证件号和链接。姓名与其他敏感信息仍需本人检查。默认 STAR 请求不接收岗位描述。岗位共写另行确认 JD 和本人补充，二者不互作证据。岗位对照将招聘原句和履历依据分列。
3. 主后端展示实际资料、目的、模型端点、费用上限和过期时间，按确认内容绑定授权。两服务使用受控网络与 20 秒 HS256 凭证。主后端请求绑定操作、资源、主体与正文摘要。Worker 在调用前、执行期间及返回前向主后端复核授权。跨主机部署另需加密传输。
4. Pi SDK 的 `createAgentSession` 使用独立的 `ModelRuntime`、内存会话及显式资源加载器。禁止继承开发机配置、工具、对话或项目文件。通过 Pi 原生扩展设置结果格式与输出上限，禁用自动重试。Worker 校验 `summary`、`suggestion`、`question` 的类型、长度和纯文本。拦截部分无依据的数字和结果表达。模型仍可能误读经历，本人负责语义核实。
5. 页面再次查询授权后才把候选放入改写栏。请求期间有新输入时保留新输入。求职准备页只允许在独立岗位副本中逐项采纳与撤销。编辑器的单段替换按 4.4 节处理。主后端比对版本、目标和原句，使用 `expected_version` 保存。冲突时显示云端新原文，重新核实公开范围后才能提交。

## 3. 备选方案与取舍

| 层次 | 实现基线 | 选择依据与代价 |
| --- | --- | --- |
| 工程 | Node.js 24、pnpm 12、严格 TypeScript、ESM / NodeNext | 与后端容器主版本一致。独立 package、锁文件和构建，避免 Pi 加载方式影响现有服务 |
| HTTP | NestJS 11.2.12、同版 platform-fastify、Fastify 5.12.8 | 使用 FastifyAdapter、Nest Guard 和 Pipe。现有 backend 继续用 Express。插件按 Fastify 主版本检查，禁止依赖 Express 中间件 |
| 运行时 | @earendil-works/pi-coding-agent 1.12.0 | 使用 Pi 原生会话和 MCP。业务层维护授权、数据校验及回执，不实现推理循环 |
| 存储 | Prisma 7.10.1、同版 client 和 adapter-pg、PostgreSQL | 复用数据库实例，独立数据库、账号和现行 schema。Worker 与 API 各有连接池，所有副本连接上限合计须给主服务留足余量 |
| 调度 | PostgreSQL 任务表、短事务领取、租约 | 创建和排队一次提交。代价是轮询与索引维护。确认队列影响主库后再评估独立消息系统和事务发件箱 |
| 交互 | REST 202 与状态轮询 | 页面刷新后凭任务 ID 恢复。首版只展示阶段与校验后的结果，避免把流式半成品写进编辑器 |

WorkerModule 通过 ExecutionModule 引入 RunsModule。Nest Provider 使用构造注入。各服务用独立锁文件固定版本。API 和 Worker 使用同一镜像的不同入口。

## 4. 详细设计

```mermaid
flowchart LR
  UI[求职准备] --> B[backend]
  B --> R[(简历库)]
  B --> A[Agent API]
  A --> D[(Agent 库)]
  W[Agent Worker] --> D
  W -->|复核授权| B
  W --> P[Pi Runtime]
  P --> M[获准的模型端点]
```

同一镜像两个入口，Compose 通过可选 profile 启动。API 仅内网可达，Worker 无业务监听端口。只有 Worker 持有模型凭据，Agent 两个进程都没有简历库权限。浏览器继续只消费 backend 的 OpenAPI。

### 4.1 NestJS 模块与依赖方向

遵循 [NestJS 模块规范](https://docs.nestjs.com/modules)和 [自定义 Provider 规范](https://docs.nestjs.com/fundamentals/custom-providers)。沿用简序 PROJECT.md 第三节的四层分区和模块公共入口约定。四层目录属于项目约定，NestJS 模块的运行时可见性由 `@Module` 的 imports、providers 和 exports 控制。

```text
agent/src/
├── main.ts                       # FastifyAdapter 启动 AppModule
├── app.module.ts
├── worker.ts                     # createApplicationContext(WorkerModule)
├── worker.module.ts
├── config/                       # 按进程校验环境变量
├── core/
│   └── database/                 # DatabaseModule、PrismaService
├── mcp.ts                        # 本地工具入口
└── modules/
    ├── resume/                   # 简历材料校验与整理
    ├── runs/                     # RunsModule、RunsService、仓储与事务
    ├── runs-api/                 # Controller、Guard、Pipe 和健康检查
    └── execution/                # ExecutionModule、任务领取、续租和执行
```

- **HTTP 入口**由 AppModule 导入 RunsApiModule，后者导入 RunsModule。BackendGuard 核验凭据，SubmissionPipe 通过 Zod 检查提交对象，Controller 调用 RunsService。Fastify 类型仅出现在传输层。

- **持久化**由 RunsModule 引入 DatabaseModule，内部仓储封装 Prisma 和参数化 SQL。RunsService 负责状态迁移和事务边界，只导出业务操作。PrismaService 按进程管理连接，在 Nest 生命周期钩子中释放资源。两个入口均启用关闭钩子。

- **模块边界**由各域的 `index.ts` 提供跨域具名导出。模块内部用具体文件路径，避免入口循环引用。common 和 core 不导入业务模块。每个 Provider 由所属模块注册一次。


### 4.2 Google TypeScript 与工程检查

遵循 [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html)。在 agent 内独立维护配置，以 backend 的 ESLint、Prettier 和严格类型检查为基线。以下包含项目对框架和传输协议的适配约定。

| 范围 | 实施要求 |
| --- | --- |
| 文件与命名 | 文件采用 Nest 角色后缀，如 `runs.service.ts`、`create-run.dto.ts`。类和接口用 PascalCase，方法与变量用 camelCase，模块级常量可用 UPPER_CASE。接口不加 I 前缀 |
| 导入与导出 | 应用源码使用具名导出。仅类型依赖使用 `import type`。装饰器元数据依赖的 DTO 类和构造注入类保留值导入 |
| 类型安全 | 开启 strict，显式声明模块边界返回类型。外部数据先按 unknown 接收再校验。禁止显式 any、非空断言和用断言代替校验。对象契约优先 interface，联合类型用 type，运行时契约由 Zod 和 Nest Pipe 校验 |
| 协议映射 | 线上 JSON 保持 snake_case，在边界显式映射到 camelCase。命名规则例外只限外部字段，生成代码独立存放 |
| 可读性 | 优先 const 和 readonly，省略默认 public，控制分支使用大括号。使用两空格、单引号、分号和 80 列格式化目标。复杂公共契约用 JSDoc 说明约束和副作用 |
| 自动检查 | 提供 `lint`、`format:check`、`types:check`、`test` 和 `build` 脚本。类型感知 ESLint 检查不安全赋值、遗漏的 Promise 和命名，Prettier 负责排版。代码审查核对模块依赖、授权边界和异常恢复 |

使用 Node 测试运行器与 Nest TestingModule 分别组装两个根模块。验证 API 无模型密钥仍可启动、Worker 可替换运行时、并发任务上下文互不泄漏，以及关闭时停止领取并释放数据库连接。

### 4.3 接口与数据

公开契约由主后端的 `backend/openapi.json` 维护并生成前端客户端。内部服务使用受限客户端与独立校验。原始模型响应、供应商密钥和 Agent 数据库均不对浏览器开放。

| 公开接口 | 处理规则 |
| --- | --- |
| POST /api/agent/consents | 预览并创建一次授权。只读取内部策略，不调用模型 |
| POST /api/agent/runs | 提交 consent_id、confirmed 与预览后的 input。确认匹配后以授权 ID 作为 run_id，返回 202 |
| GET /api/agent/runs | 本人当前会话尚未过期、未撤回且已确认的授权索引。取内容仍需再次核验版本 |
| GET /api/agent/runs/{run_id} | 按主体查询状态、事件序号与到期时间，成功附校验后的候选 |
| DELETE /api/agent/runs/{run_id} | 先撤销主后端访问权，再取消在途任务并清除内容，返回 204 |
| /api/career/documents 与 /api/career/copies | 读本人选段、创建独立副本、按版本改写一个片段 |
| /api/career/records | 机会记录、跟进状态和当时可见附件。按本人留存选择创建，可单独删除 |

Agent 内网提供 `GET /internal/v1/policy`、`POST /internal/v1/runs` 和单项 GET、DELETE。Worker 以服务凭证访问主后端 `POST /api/internal/agent/authorization`。任务不存在或跨账号返回 404，过期或撤权返回 410，版本或内容冲突返回 409，资料不合规返回 422，次数或预算用尽返回 429，模型未开启或服务不可用返回 503。状态轮询使用任务 ID，不开公开事件流。

| Prisma 模型 | 字段与约束 |
| --- | --- |
| Run | UUID、主体、稿件引用、版本、目标、授权引用、能力与策略快照、请求摘要、状态、attempt、lease_until、cancel_at、last_seq、时间戳。主体与幂等键联合唯一，按状态与创建时间、状态与租约建索引 |
| Payload | run_id 一对一，输入与候选密文、密钥版本、expires_at。到期索引供批量清理 |
| RunEvent | run_id 与 seq 联合主键，阶段、错误码、时间。与 Run 状态同事务写入 |
| Invocation | run_id 与调用序号联合唯一，记录发送意图、模型、供应商请求号、实际 token、价格版本、预留额与结算状态 |
| Budget | 主体与周期联合唯一，限额、预留和已用金额按最小计价单位存储。并发条件更新防止超额 |
| WorkerState | 按策略版本记录最近心跳，策略不一致或心跳失效时拒绝新预览 |

同键同摘要返回原任务，同键不同摘要拒绝。摘要覆盖授权内容与参数。临时输入和结果用 AES-256-GCM 加密，绑定任务和用途。自预览起 15 分钟到期。成功后只保留临时候选，失败或撤回后删除正文。到期立即拒绝访问，Worker 运行时周期性清理。主库的 AgentGrant 绑定用户、登录标识、会话版本、选段和策略。刷新访问令牌保留登录标识，退出时封闭本次登录。旧令牌没有标识时需重新登录，历史空标识授权全部拒用并加入清理。删除稿件时撤回所有关联授权，清理失败由主后端重试。

CareerRecord 只在明确留存后写入。主库默认禁止新增留存。开发联验选择 30 天，生产期限及备份策略待定。稿件、附件快照和机会记录独立删除。浏览器不能写渠道回执，当前只有服务内部的验证用例。

### 4.4 编辑器指令与可见选段

- 浏览器在本地将明确的快捷指令交给现有编辑器操作。需要 Pi 识别时，`navigate` 仅接受 `context` 中一条不超过 300 字符的指令，`source` 为空，禁止关联稿件、选段或范围。沿用单次授权、队列和费用策略。Pi 原生会话只输出预设的 `action`，服务校验后提供对应中文说明。遇到额外属性、未定义操作或操作与能力不匹配时拒绝结果。模型不能指定链接、选择器、代码、目标字段值或排版数值。
- 确认目标后按页面当前状态定位。字号和行距调整先检查用户语句能否支持该方向，再从编辑器现有档位计算前后值。无法核对时仅打开排版供选择。需要写入时单独确认，模型无写权限。
- 云稿正文用现有 `target` 和 `expected_version` 锚定章节、条目和文本节点。可选的 `range_start`、`range_end` 必须成对提交，按去除两端空白后的节点文本计算 UTF-16 左闭右开区间。仅改写、岗位共写、经历核对和面试可以指定范围。主后端重读本人可见原文，检查范围、代理对、选段及授权摘要。模型只收到确认过的文字。试填和未绑定云稿的文字按独立选段处理。
- 浏览器采纳前重读授权，使用本机稿件写锁复核账号、版本、选区和未同步修改。在对应节点内转义替换，保持同名条目、相邻文字、列表、链接和强调不变。已有内容使用原编辑器的撤销与同步机制，试填只更新待添加内容。编辑与岗位副本入口分别受 [DEC-JS-07 和 DEC-JS-03](09-求职者全旅程与Agent产品设计.md) 约束。

### 4.5 求职助手专项约束

[设计 09](09-求职者全旅程与Agent产品设计.md) DEC-JS-08 至 11 与[计划 05](../plan/05-求职助手联动与可靠性实施计划.md)共同约束本节。服务层只做授权、校验、队列、费用和保存。由 Pi 原生会话决定工具使用和后续推理，业务代码不实现模型循环、重试路由、工具调度或自主子代理。优先复用现有 MCP 校验函数，禁止把通用命令、文件、网络、浏览器控制或整个 MCP 服务开放给模型。

| 边界 | 合同与恢复 |
| --- | --- |
| 会话 | 同一次登录的访问和刷新令牌共用服务端生成的会话标识，刷新保留标识。授权绑定账号、标识与账号版本。预览、提交、列表、读、撤回及退出按同一边界执行。内部回调仍用服务签名和任务主体 |
| 结算 | 有效用量在解析与末次授权前确定。授权不通过或异常只阻止候选，保留已知费用。租约失效禁止旧 Worker 回写。发送后无可靠用量才转待核账。重复请求在锁前后共用同一判断 |
| 选段 | 复用现有定位键与 UTF-16 范围。浏览器从指令保留序号与字段，模型只能建议章节或动作。多目标、不可见、缺字段和越界时停止。用同一富文本样例核对两端 |
| 来源 | 默认改写仍排除 JD。岗位共写单独区分原文、岗位条件和经本人核实的补充，全部纳入预览、摘要、字节与版本检查。按来源验证可写语句、询问和引用。匹配关系单独存放，不能被引文覆盖。MCP 检查每项 STAR 事实的原文依据，并防止截断分工、否定和数字。缺少结果时保留追问 |
| 受控工具 | 仅免费本地策略 `local_writing` 开放 `tailor`。Pi 首轮不传本人材料，原生 `read_writing_brief` 无参数，只读一次，读取前复核授权。第二轮关闭工具并约束输出结构。整个任务至多两次模型请求，合计用量。默认单步任务不开工具，超限或模型异常不自动重发。补充材料需再次授权 |
| 机会 | 草稿随当前账号和机会保存在页面内存。服务端按意图、所有者、版本和有效期原子更新，改期保留前次约定。保密标记绑定材料来源，节点拆分不能清除。练习固定本题和回答 |
| 工程 | 主后端拷贝改用 Prisma 有条件读取，副本使用同一份版本快照。公共 REST 从 OpenAPI 生成。恢复官方控件、桌面提示及 Google TypeScript 分支规范。只在 Agent 的数据库仓储内保留受控队列 SQL |

**输入与写入。** `tailor` 的 `source`、`context`、`supplement` 分别对应本人选段、岗位要求和可选的核实补充。岗位要求最多 600 字符，补充最多 300 字符，单行选段和补充合计不超过 598 字符，为 600 字符的正文预留分句与句末标点。另检查策略允许的 UTF-8 字节数。模型选择先讲哪项事实、建议的匹配类别和要询问的岗位条件。服务按已确认分句形成可采纳的文字，用实际顺序解释改动。招聘追问核对 JD 原句，条件无法核实时改为请招聘方澄清。`match` 与 `tailor` 都返回独立 `assessment`。追问、`greeting` 与 `interview_question` 不作为正文写入。证据检查对同义改写偏保守，不能保证建议在语义上准确。

**机会与兼容。** `PATCH /api/career/records/{record_id}` 要求 `expected_version` 与 `operation`。`progress` 保存状态、跟进人、下一步和时间。改期前非空约定随同一次版本更新追加到 `agreements`。`pause` 仅改 `paused`，`detach` 仅移除快照。旧客户端混合请求需刷新升级。历史记录保留当前约定，历史列表默认为空。云端版本变化时保留输入供核对，禁止覆盖。

技术验收以 NFR-JS-04、05 和 CASE-JS-11 至 19 为准。检查前端入口、主后端、API、Worker 策略、回调、实际模型及取消。任一环节失败单独报告，不从健康检查推定模型可用。

## 5. 异常、风险与恢复

- 创建事务同时写任务、首事件、密文和预算预留。按最大输入输出和价格上限预留，缺少价格或超限时拒绝执行。
- Worker 用数据库时钟及 `FOR UPDATE SKIP LOCKED` 按创建时间和 ID 领取 queued，更新 running、递增 attempt 后提交。模型调用期间不持有事务。续租与完成均匹配当前 attempt 和有效租约。
- 发送前向主后端核验授权，随后在事务内复核租约、取消与到期时间，写 Invocation 意图。禁止 SDK 隐式重试。租约过期且无意图时有限次重排，超过上限转 failed 并释放预留。
- 已记录意图后若超时、宕机或结果丢失，进入 execution_unknown，冻结预留，等待人工核账。意图与实际发出之间也可能中断，宁可待核对也不自动重发。明确成功按实际用量结算，校验失败仍记录成本。
- 排队取消直接 cancelled 并释放预留。执行中写取消标记并中止 Pi，完成事务要求未取消。取消先提交则丢弃候选，已发送费用独立核对。终态事件与结算按唯一键防重。

## 6. 技术验证

首轮证据见[计划 04](../plan/04-求职全旅程辅助实施计划.md)，专项验证及升级演练见[计划 05](../plan/05-求职助手联动与可靠性实施计划.md)。

独立配置数据库、服务签名密钥、正文密钥、模型端点、价格、次数与日限额。每个 Worker 一次领取一项，租约 20 秒，正常每 2 秒续租，执行上限 120 秒。无发送意图的任务最多领取 3 次。停机停止领取并中止本次会话。存活看进程，就绪核查数据库。空闲时每 5 秒检查主后端就绪，执行中续租和授权核验成功才续报。策略要求同版本最近 30 秒内的心跳，实际回调与模型仍分别联验。日志不记录正文、推理过程或密钥。

| 阶段 | 放行证据 |
| --- | --- |
| 1. 工程验证 | 独立构建、Fastify inject、Prisma 真实隔离库、Pi 虚构流响应和取消。关闭 profile 后原服务正常 |
| 2. 持久执行 | 双 Worker 争抢、重复提交、取消竞态、发送前后杀进程和迟到回执。核对调用次数、事件顺序与预算守恒 |
| 3. 产品联验 | 虚构履历覆盖越权、注入文本、删除、断线恢复、并发编辑、采纳和撤销。原导入链路模型请求为零 |
| 4. 受控试用 | 单独确认模型、次数、费用与资料处理规则后验证真实供应商，记录质量、延迟、取消与账单差异。生产验收另行授权 |

回滚时关闭新建入口与新调用，继续提供查询、取消、清理和核账，待在途任务收敛后停用 Worker。保留可读取现行数据的镜像，遵循仓库现行 schema 约定，禁止通过重置数据库回滚。

### 参考资料

[Nest Fastify 适配器](https://docs.nestjs.com/techniques/performance) · [Pi Agent Core](https://www.npmjs.com/package/@earendil-works/pi-agent-core/v/1.12.0) · [Pi AI](https://www.npmjs.com/package/@earendil-works/pi-ai/v/1.12.0) · [Prisma 连接池](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool) · [PostgreSQL 行锁](https://www.postgresql.org/docs/current/sql-select.html)
