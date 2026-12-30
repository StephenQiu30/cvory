# 简序 Agent 服务

Node.js 24、pnpm 12、NestJS 11、Fastify 5、Prisma 7、PostgreSQL 和 Pi。遵循 [项目规范](../PROJECT.md) 与 [架构设计](../workspace/content/design/07-Agent服务技术选型与架构设计.md)。

## 初始化范围

API 只提供 `GET /health/live` 和 `GET /health/ready`。就绪检查对五张表做只读查询，数据库不可用时返回 503。Worker 使用独立 Nest 应用上下文，启动检查后每 30 秒检查数据库并记录心跳。两个入口均响应终止信号并释放连接。

模型会话与工具调度采用 Pi 原生机制。当前仅保留本地 MCP 原型用于探索能力边界，尚未定义项目 Skill，也没有接入真实投递。执行 pnpm build 后可用 pnpm career 启动 Pi，项目配置见 .pi/mcp.json。使用真实资料前须核对项目可信范围和模型数据处理方式。API 和 Worker 不会自动启动 Pi。

## 本地运行

在 agent 目录使用独立的 PostgreSQL 空库和专用账号。参考 .env.example 创建本地 .env，设置 AGENT_DATABASE_URL。服务不会回退使用 backend 的 DATABASE_URL。仅对新建开发库执行 db push，启动进程不会修改表结构。

```sh
pnpm install --frozen-lockfile
pnpm exec prisma db push
pnpm build
pnpm start
```

另一终端在相同目录执行 `pnpm worker`。API 默认监听 3002，使用 `curl -fsS http://127.0.0.1:3002/health/ready` 检查。

## Compose

在仓库根目录的 shell 或根 .env 设置容器可达的 AGENT_DATABASE_URL。连接宿主机数据库时使用 host.docker.internal。先按上文初始化同一开发库，再执行以下命令。两个进程共享镜像，API 仅在容器网络内监听 3002。

```sh
docker compose --profile agent build cvory-agent
docker compose --profile agent up -d --no-build cvory-agent cvory-agent-worker
docker compose --profile agent logs cvory-agent-worker
docker compose --profile agent stop cvory-agent-worker cvory-agent
```

## 检查

```sh
pnpm format:check
pnpm lint
pnpm types:check
pnpm test
bash tests/postgres.sh
```

pnpm test 先生成 Prisma 客户端并编译。最后一项需要本地 PostgreSQL 命令行工具、Bash 和 curl，以普通用户启动临时回环数据库，验证真实进程启动、停库响应和退出，然后清理临时实例。所有检查均无需模型密钥。
