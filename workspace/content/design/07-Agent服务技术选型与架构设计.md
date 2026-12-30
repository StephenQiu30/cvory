# Agent 服务技术选型与架构设计

**已完成工程初始化。** 当前实现覆盖健康检查、Worker 启动与心跳、Prisma 数据模型和本地 MCP 原型。[多 Agent 协作](08-简历多Agent协作设计.md)仅作探索参考。下文的业务接口、任务调度、费用结算和用户交互仍属设计，模型出口关闭。 在仓库顶层增加独立的 `agent/`。后端掌握身份、稿件和写入权，Agent 负责执行受限任务并返回候选内容。模型故障时，用户仍能导入、编辑、保存和导出。

[AI 功能边界](../requirement/07-AI功能边界.md)继续生效。下文以登录用户主动请求改写一条已保存的经历为验证场景。具体功能、供应商、数据处理地区、保留期限和费用规则待确认。默认关闭入口及模型出口，导入流程保持零模型调用。

[需求 15](../requirement/15-求职全旅程辅助需求.md) · [主设计 09](09-求职者全旅程与Agent产品设计.md)

## 1. 设计目标、约束与对应规格

服务承担 BR-JS-01、NFR-JS-01、02 和 DR-JS-02 的隔离与恢复要求。以下为拟议接入方案，当前 Worker 仅检查数据库与心跳。

## 2. 关键场景与流程


1. 编辑器先完成保存，显示即将发送的选段、接收方和费用上限。用户确认后提交版本、稳定条目标识、字段和选段摘要。未保存或版本冲突时停止。
2. backend 校验登录、所有权和字段白名单，从该版本重新提取选段并比对摘要。仅发送确认过的文字，排除其他章节、头像、附件和联系方式。若脱敏改变文本，重新预览确认。
3. backend 通过内网 TLS 和短期签名令牌调用 Agent。校验签发方、受众、有效期、操作范围和主体。主体由 backend 派生，浏览器不能指定。每次读、取消和订阅均复核稿件权限和任务归属。
4. Worker 只接受结构化候选 `{suggestion, warnings}`。严格限制字段、纯文本和长度。新增数字、日期或指标触发拦截，语义真实性仍需本人核对。拒绝任意文档补丁和 HTML。
5. 编辑器展示原文与建议。采纳前再次检查本地未保存变化、条目标识、版本和原文摘要。任一变化均阻止自动替换。本人确认后在编辑器中形成一次可撤销操作，沿用现有 `contract_version=1` 和 `expected_version` 保存。冲突保留双方文本供比较。撤销也按当前版本保存。

## 3. 备选方案与取舍

| 层次 | 建议基线 | 选择依据与代价 |
| --- | --- | --- |
| 工程 | Node.js 24、pnpm 12、严格 TypeScript、ESM / NodeNext | 与后端容器主版本一致。独立 package、锁文件和构建，避免 Pi 加载方式影响现有服务 |
| HTTP | NestJS 11.2.12、同版 platform-fastify、Fastify 5.12.8 | 使用 FastifyAdapter、Nest Guard、Pipe 和 Swagger。现有 backend 继续用 Express。插件按 Fastify 主版本检查，禁止依赖 Express 中间件 |
| 运行时 | @earendil-works/pi-coding-agent 1.12.0 | 使用 Pi 原生会话和 MCP。业务层维护授权、数据校验及回执，不实现推理循环 |
| 存储 | Prisma 7.10.1、同版 client 和 adapter-pg、PostgreSQL | 复用数据库实例，独立数据库、账号和现行 schema。Worker 与 API 各有连接池，所有副本连接上限合计须给主服务留足余量 |
| 调度 | PostgreSQL 任务表、短事务领取、租约 | 创建和排队一次提交。代价是轮询与索引维护。确认队列影响主库后再评估独立消息系统和事务发件箱 |
| 交互 | REST 202、状态查询、按需 SSE | 页面刷新后凭任务 ID 恢复。首版只展示阶段与校验后的结果，避免把流式半成品写进编辑器 |

WorkerModule 通过 ExecutionModule 引入 RunsModule。Nest Provider 使用构造注入。Pi 独立管理会话，服务端接入仍待验证。版本为候选组合。建项时锁定直接与传递依赖，用编译后的容器验证 ESM、Prisma 生成、Fastify 启动及 Pi 流式调用。

## 4. 详细设计

```mermaid
flowchart LR
  UI[编辑器] --> B[backend]
  B --> R[(简历库)]
  B --> A[Agent API]
  A --> D[(Agent 库)]
  W[Agent Worker] --> D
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
├── common/                       # 通用 Guard、Pipe、Filter、Interceptor
├── core/
│   └── database/                 # DatabaseModule、PrismaService

├── mcp.ts                        # 本地工具入口
└── modules/
    ├── resume/                   # 简历材料校验与整理
    ├── runs/                     # RunsModule、RunsService、仓储与事务
    ├── runs-api/                 # RunsApiModule、RunsController、dto/

    └── execution/                # ExecutionModule、任务领取、续租和执行
```

- **HTTP 入口**由 AppModule 导入 RunsApiModule，后者导入 RunsModule。Guard 验证身份，Pipe 校验 DTO，Controller 调用 RunsService，Filter 映射错误，Interceptor 记录耗时。Fastify 类型仅出现在传输层。

- **持久化**由 RunsModule 引入 DatabaseModule，内部仓储封装 Prisma 和参数化 SQL。RunsService 负责状态迁移和事务边界，只导出业务操作。PrismaService 按进程管理连接，在 Nest 生命周期钩子中释放资源。两个入口均启用关闭钩子。

- **模块边界**由各域的 `index.ts` 提供跨域具名导出。模块内部用具体文件路径，避免入口循环引用。common 和 core 不导入业务模块。每个 Provider 由所属模块注册一次。



### 4.2 Google TypeScript 与工程检查

遵循 [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html)。在 agent 内独立维护配置，以 backend 的 ESLint、Prettier 和严格类型检查为基线。以下包含项目对框架和传输协议的适配约定。

| 范围 | 实施要求 |
| --- | --- |
| 文件与命名 | 文件采用 Nest 角色后缀，如 `runs.service.ts`、`create-run.dto.ts`。类和接口用 PascalCase，方法与变量用 camelCase，模块级常量可用 UPPER_CASE。接口不加 I 前缀 |
| 导入与导出 | 应用源码使用具名导出。仅类型依赖使用 `import type`。装饰器元数据依赖的 DTO 类和构造注入类保留值导入 |
| 类型安全 | 开启 strict，显式声明模块边界返回类型。外部数据先按 unknown 接收再校验。禁止显式 any、非空断言和用断言代替校验。对象契约优先 interface，联合类型用 type，运行时校验 DTO 用 class |
| 协议映射 | 线上 JSON 保持 snake_case，在边界显式映射到 camelCase。命名规则例外只限外部字段，生成代码独立存放 |
| 可读性 | 优先 const 和 readonly，省略默认 public，控制分支使用大括号。使用两空格、单引号、分号和 80 列格式化目标。复杂公共契约用 JSDoc 说明约束和副作用 |
| 自动检查 | 建项时提供 `lint`、`format:check`、`types:check`、`test` 和 `build` 脚本。类型感知 ESLint 检查不安全赋值、遗漏的 Promise 和命名，Prettier 负责排版。代码审查核对模块依赖、授权边界和异常恢复 |

使用 Node 测试运行器与 Nest TestingModule 分别组装两个根模块。验证 API 无模型密钥仍可启动、Worker 可替换运行时、并发任务上下文互不泄漏，以及关闭时停止领取并释放数据库连接。

### 4.3 接口与数据

公开路径建议为 `/api/agent/runs`，内部对应 `/internal/v1/runs`。后端使用独立生成的内部客户端，向前端只暴露业务 DTO。禁止透传供应商响应。

| 方法与相对路径 | 契约 |
| --- | --- |
| POST / | 必填 Idempotency-Key。提交 capability、resume_id、expected_version、target、source_digest、consent_id。内部增加授权选段和策略版本。返回 202 与 run_id、status、created_at |
| GET /{id} | 返回状态、last_seq、有效期，成功时附候选，失败时附稳定错误码。禁止缓存 |
| POST /{id}/cancel | 幂等返回当前状态。已经完成的任务保留终态 |
| GET /{id}/events | 可选阶段流。按 Last-Event-ID 补发已提交事件，去重键为 run_id 与 seq。断线不取消，游标过期改查快照 |

越权与不存在统一 404，版本或幂等冲突 409，输入不合规 422，超额 429，服务关闭或不可用 503。响应附 request_id。创建超时沿用原键重试。

| Prisma 模型 | 字段与约束 |
| --- | --- |
| Run | UUID、主体、稿件引用、版本、目标、授权引用、能力与策略快照、请求摘要、状态、attempt、lease_until、cancel_at、last_seq、时间戳。主体与幂等键联合唯一，按状态与创建时间、状态与租约建索引 |
| Payload | run_id 一对一，输入与候选密文、密钥版本、expires_at。到期索引供批量清理 |
| RunEvent | run_id 与 seq 联合主键，阶段、错误码、时间。与 Run 状态同事务写入 |
| Invocation | run_id 与调用序号联合唯一，记录发送意图、模型、供应商请求号、实际 token、价格版本、预留额与结算状态 |
| Budget | 主体与周期联合唯一，限额、预留和已用金额按最小计价单位存储。并发条件更新防止超额 |

同键同摘要返回原任务，同键不同摘要拒绝。摘要覆盖授权内容与参数，采用服务端带密钥摘要。正文与结果建议最多保留 24 小时，终态立即清输入。删除稿件或注销时 backend 持久记录清理请求并重试至确认，Agent 取消在途任务、清除内容并拒收迟到结果。保留期和备份清理须在开放前确定。

## 5. 异常、风险与恢复

- 创建事务同时写任务、首事件、密文和预算预留。按最大输入输出和价格上限预留，缺少价格或超限时拒绝执行。
- Worker 用数据库时钟及 `FOR UPDATE SKIP LOCKED` 按创建时间和 ID 领取 queued，更新 running、递增 attempt 后提交。模型调用期间不持有事务。续租与完成均匹配当前 attempt 和有效租约。
- 发送前在事务内复核取消、授权有效期和预算，写 Invocation 意图。禁止 SDK 隐式重试。租约过期且无意图时有限次重排，超过上限转 failed 并释放预留。
- 已记录意图后若超时、宕机或结果丢失，进入 execution_unknown，冻结预留，按供应商回执或人工核账收敛。意图与实际发出之间也可能中断，宁可待核对也不自动重发。明确成功按实际用量结算，校验失败仍记录成本。
- 排队取消直接 cancelled 并释放预留。执行中写取消标记并中止 Pi，完成事务要求未取消。取消先提交则丢弃候选，已发送费用独立核对。终态事件与结算按唯一键防重。

## 6. 技术验证

按[计划 04](../plan/04-求职全旅程辅助实施计划.md)记录授权与恢复证据。

配置分离数据库连接、内部验签公钥、模型密钥、出口白名单、并发、超时和预算。停机先停止领取，再等待在途任务或交由租约恢复。存活检查只看进程，就绪检查验证数据库和配置，Worker 上报心跳。监控排队时长、首 token 延迟、成功率、未知调用数和预留余额。日志只记关联 ID、阶段、耗时与错误码，禁止正文、推理过程和密钥。

| 阶段 | 放行证据 |
| --- | --- |
| 1. 工程验证 | 独立构建、Fastify inject、Prisma 真实隔离库、Pi 虚构流响应和取消。关闭 profile 后原服务正常 |
| 2. 持久执行 | 双 Worker 争抢、重复提交、取消竞态、发送前后杀进程和迟到回执。核对调用次数、事件顺序与预算守恒 |
| 3. 产品联验 | 虚构履历覆盖越权、注入文本、删除、断线恢复、并发编辑、采纳和撤销。原导入链路模型请求为零 |
| 4. 受控试用 | 单独确认模型、次数、费用与资料处理规则后验证真实供应商，记录质量、延迟、取消与账单差异。生产验收另行授权 |

回滚时关闭新建入口与新调用，继续提供查询、取消、清理和核账，待在途任务收敛后停用 Worker。保留可读取现行数据的镜像，遵循仓库现行 schema 约定，禁止通过重置数据库回滚。

### 参考资料

[Nest Fastify 适配器](https://docs.nestjs.com/techniques/performance) · [Pi Agent Core](https://www.npmjs.com/package/@earendil-works/pi-agent-core/v/1.12.0) · [Pi AI](https://www.npmjs.com/package/@earendil-works/pi-ai/v/1.12.0) · [Prisma 连接池](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool) · [PostgreSQL 行锁](https://www.postgresql.org/docs/current/sql-select.html)
