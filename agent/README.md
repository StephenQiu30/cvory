# 简序 Agent 服务

Node.js 24、pnpm 12、NestJS 11、Fastify 5、Prisma 7、PostgreSQL 和 Pi。遵循[项目规范](../PROJECT.md)与[架构设计](../workspace/content/design/07-Agent服务技术选型与架构设计.md)。网页入口为[求职准备](../frontend/README.md#求职准备)和[编辑器悬浮助手](../frontend/README.md#悬浮助手)，账号、稿件、授权与机会记录由[主后端](../backend/README.md#求职准备与服务边界)管理。

## 运行边界

- API 的 `GET /health/live` 检查进程，`GET /health/ready` 对六张表做只读检查。内部接口仅接收主后端签发的短期凭证。模型策略还要求同一策略版本的 Worker 最近 30 秒内有心跳。空闲时每 5 秒检查一次主后端就绪，执行中续租且复核授权成功才更新心跳。心跳不能证明模型已返回合格结果。
- Worker 使用独立的 Nest 应用上下文，负责领取任务和核对授权。Pi 的 `createAgentSession`、`ModelRuntime`、`SessionManager.inMemory` 管理每次推理。会话不加载用户目录、项目文件、历史、内置工具或 Skill。通过 Pi 原生扩展指定结构化结果，关闭自动重试。
- 方向、经历核对、岗位匹配、STAR 改写、开场白、面试问答、跟进、录用比较分别采用独立指令。STAR 只接收所选原句。候选包含说明、建议和追问，岗位对照另含四类判断。不能写稿或发送申请。规则可以拦截部分虚构数字和业绩，语义仍需本人核实。
- 普通选段改写只精简现有事实，保留参与程度、否定、数字和结果。原句已精简时允许建议保留原句。缺少结果时先追问，不能将假设或示例作为经历。未通过原文校验的结果不能用于替换。
- 岗位共写 `tailor` 仅在免费本地策略下开放。Pi 原生会话首轮只要求调用无参数工具 `read_writing_brief`。工具复核授权后只返回本次选段、岗位要求和可选的本人补充。第二轮关闭工具，模型给出侧重点、匹配判断和问题。候选正文仅使用已确认的分句，招呼语、追问和模拟面试题分开呈现。补充及换岗均需新预览。一个任务最多一次读取、两次模型请求，按任务累计用量。
- 页面识别任务 `navigate` 只接收一条指令，原生 Pi 会话按独立 JSON Schema 选择单个 `action`。服务校验枚举并生成说明，页面使用原有业务操作。Agent 无浏览器、任意链接、改稿或投递权限。字号与行距方向不能核实时回到排版设置，实际调整另需本人确认。
- 同一授权对应一个任务。已有有效用量时，即使最后的授权复核中断或用户已取消，费用仍按同一调用结算一次，候选不再公开。发送意图写入后结果不明时冻结预留并标记 `execution_unknown`，不会自动重发。任务最长运行 120 秒。授权自预览起 15 分钟失效。成功后清除输入，撤回或失败时删除临时正文，到期由 Worker 清理。事件和用量不存正文。

## 本地运行

1. 准备一个空的 PostgreSQL 开发库和独立账号。将 [.env.example](.env.example) 复制为本地 `.env` 并配置 `AGENT_DATABASE_URL`。该服务不会读取主库的 `DATABASE_URL`。已有库先备份并使用 `prisma migrate diff` 核对结构，启动进程不会改表。
2. Ollama 运行在本机时使用 `http://127.0.0.1:11434/v1`。先看 `ollama list`，缺少时才运行 `ollama pull qwen3:1.7b`。本地量化模型约 1.4 GB，无需模型密钥。示例上下文为 4096，给指令与输出分别留出 1024，超长材料需要先缩短。
3. 用 `openssl rand -hex 32` **分别生成两次**。将一份设为主后端与 Agent 共用的 `AGENT_INTERNAL_SECRET`，另一份仅设为 Agent API 与 Worker 共用的 `AGENT_PAYLOAD_KEY`。不要复用登录密钥。配置 `AGENT_ENABLED=true`，确认主后端端口和两端的服务地址相符。
4. 本机 Ollama 的输入、输出和当日预算均填 0，默认每个账号每天最多 30 次，按 UTC 日期统计。外部地址需 HTTPS、价格、预算和 Worker 专用密钥。价格以每千 token 的微美元计，日限额以微美元计。修改地址或价格后须重新预览。
5. 在 `agent/` 执行下列命令。仅对新建空库执行初始化。

```sh
pnpm install --frozen-lockfile
pnpm exec prisma db push
pnpm build
pnpm start
```

另一终端在相同目录执行 `pnpm worker`。API 默认监听 3002。按主后端与前端说明启动服务后，在浏览器进入 `/career`。未开启模型时，手动准备、原有编辑与导出仍可使用。

## 可选模型

`AGENT_MODEL` 是默认模型。可在 API 与 Worker 同时设置 `AGENT_ALTERNATE_MODELS`，用英文逗号分隔已部署的其他模型 ID。留空时沿用单模型配置。仅可列入使用相同接收方、接口、凭据、上下文窗口和输入输出单价的模型。配置清单不探测供应商的模型可用性。

清单参与策略版本计算。更新前先等队列清空，变更后重新预览。API 和 Worker 均校验选择，Worker 按所选模型记录调用并交给 Pi，所有模型共用账号日限额。

## Compose

根目录 [.env.example](../.env.example) 展示共享配置。容器访问宿主机使用 `host.docker.internal`，主后端通过 `http://cvory-agent:3002` 访问 API。两个 Agent 进程共享镜像，Worker 无监听端口，API 不映射宿主机端口。先初始化对应开发库，再按需构建和启动。

```sh
docker compose --profile agent config -q
docker compose --profile agent build cvory-agent
docker compose --profile agent up -d --build cvory-backend cvory-frontend cvory-agent cvory-agent-worker
docker compose --profile agent logs cvory-agent-worker
```

停止新请求时将 `AGENT_ENABLED` 设为 `false` 并更新 API 和 Worker。保留原有数据库及密钥，让查询、撤回和清理继续工作。在途记录核对完毕后可停用这两个容器。

## 检查

```sh
pnpm format:check
pnpm lint
pnpm types:check
pnpm test
bash tests/postgres.sh
```

单测使用真实 Pi SDK 与本地流式响应替身。最后一项需要 PostgreSQL 命令行工具、Bash 和 curl，以普通用户启动独立回环库，验证并发预留、杀进程、撤权、迟到回执和停库。以上测试不调用真实模型。真实本地 Ollama 另跑[主后端联验](../backend/README.md#求职准备与服务边界)。

## 可选的本地 MCP

构建后可用 `pnpm career` 启动 Pi CLI，项目配置见 [.pi/mcp.json](.pi/mcp.json)。`check_star` 要求情境、任务、行动和结果来自本条引文，结果未知时留空并给出追问。引文需保留协助、团队、否定等限定语和完整数字。`check_greeting` 与 `prepare_application` 共用事实核对，后者仅生成手动发送的草稿。`compare_requirements` 检查岗位原句、履历引文和重复项，缺少依据时传 `unknown` 与 `null`。CLI 有独立的模型设置和信任范围，不会随网页启动。此次没有固定 Skill 清单或接入招聘渠道。
