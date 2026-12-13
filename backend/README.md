# 简序 API

NestJS、Prisma ORM、PostgreSQL、Redis 与 MinIO。使用 Node.js 24、pnpm 12，在本目录执行下列命令。Compose 从仓库根目录读取环境变量，本机进程读取 `backend/.env` 或当前 shell。参考[环境变量示例](../.env.example)，本机直连时将容器内地址换成实际宿主机地址。

## 首次运行

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium --only-shell
pnpm exec prisma validate
```

Linux 需要 antiword、中文字体及 Chromium 系统库，macOS 读取 DOC 使用系统 textutil。配置 `DATABASE_URL`、`REDIS_URL`、`JWT_ACCESS_SECRET`、`JWT_REFRESH_SECRET`。生产环境须提供独立密钥。数据库连接串使用 `postgresql://` 或 `postgres://`，服务和 Prisma CLI 共用同一配置。

- 已有数据库执行 `pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`，退出码 0 表示与 Prisma 模型一致。差异需先核对，应用启动不会改表。
- 新建的空数据库确认连接目标后执行一次 `pnpm exec prisma db push`，再执行 `pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`。仅对空库使用初始化命令。
- `pnpm dev` 编译并监听修改，或执行 `pnpm build` 后运行 `pnpm start`。默认监听 3001，Compose 映射到 4400。前端默认地址为 `http://127.0.0.1:3000`。前端另选端口时同步设置 `FRONTEND_ORIGIN` 和 `FRONTEND_INTERNAL_URL`。
- `/api/health` 检查进程，`/api/health/ready` 分别检查用户表查询和 Redis。SMTP、MinIO 和 Chromium 需另行联验。

## 文件与账号

SMTP 使用 `SMTP_*` 配置。MinIO 复用已有桶，默认 `cvory-avatars`。后端用 `S3_ENDPOINT_URL`、`S3_REGION` 和 `S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` 访问桶内头像，需对头像前缀具有读写权限。服务不建桶、不修改桶策略。浏览器使用 `S3_PUBLIC_BASE_URL` 加对象键读取图片，需提供可访问的头像地址。回环地址仅适用于同机浏览器。打印服务经内部端点读取对应头像，避免容器回环地址问题。游客的内嵌 JPEG 随当前快照提交。

`openapi.json` 是单一 HTTP 契约。构建时生成 TypeScript 类型和 Prisma Client，运行时通过 Ajv 校验请求。Swagger UI 位于 `/api/docs`，ReDoc 位于 `/api/redoc`。前端在 `frontend/` 执行 `pnpm openapi:gen` 从仓库契约生成客户端。联调时可通过 `OPENAPI_SCHEMA_URL` 指定接口文档地址。

## 验证

`pnpm format:check`、`pnpm lint`、`pnpm types:check` 和 `pnpm build && node --test tests/files.test.cjs` 覆盖格式、编码规范、类型、文件转换和可见性。完整 `pnpm test` 还需要 `APP_ENV=test`、独立 PostgreSQL、Redis、可写 MinIO 测试桶和已经运行的前端打印页。显式指定上述地址、桶与测试凭据。浏览器测试要求前端由 `http://127.0.0.1:<端口>` 提供，构建时的 `NEXT_PUBLIC_API_BASE_URL` 需指向测试进程监听的 `http://127.0.0.1:<BACKEND_PORT>/api`，后端测试端口默认 3001。测试替换发信器，在隔离实例写入虚构账号、简历和头像，不得指向业务库。可参考[后端 CI](../.github/workflows/backend.yml)。
