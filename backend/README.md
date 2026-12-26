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
- `/api/health` 检查进程，`/api/health/ready` 分别检查用户表查询和 Redis。第三方授权、MinIO 和 Chromium 需另行联验。

## 登录与用户管理

1. 在 [GitHub OAuth Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) 和 [Google Web 客户端](https://developers.google.com/identity/openid-connect/openid-connect) 登记回调地址 `${FRONTEND_ORIGIN}/auth/callback`。本机默认 `http://127.0.0.1:3000/auth/callback`，Compose 默认 `http://127.0.0.1:4399/auth/callback`。线上使用 HTTPS。浏览器访问地址必须与配置同源，不能混用 localhost 和 127.0.0.1。反向代理日志不要记录回调参数。
2. 后端配置 `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`。密钥只留在服务端。未配置的渠道返回 503。浏览器需允许授权窗口并支持 BroadcastChannel。Redis 6.2+ 保存一次性授权状态和 PKCE 校验值，五分钟过期。每个来源 IP 每分钟最多发起 60 次，反向代理部署注意共享来源地址。
3. 首次登录默认普通用户。使用 Prisma Studio 或受控数据库工具核对用户 ID 和第三方身份。经授权后，在已构建的后端目录执行 `node dist/modules/auth/provision.js bootstrap USER_ID github:123456`。示例身份须替换为实际的 `github:数字ID` 或 `google:sub`。仅在没有管理员且身份匹配时生效，重新登录后从头像菜单进入「用户管理」。
4. 已有库先备份、核对结构差异并经授权应用新增字段和管理记录表。旧令牌失效，旧稿件仍归原用户 ID。旧账号没有第三方身份，须独立核验原账号归属和第三方稳定 ID 后，使用 `node dist/modules/auth/provision.js link USER_ID google:SUB` 关联，再由用户登录。命令拒绝覆盖已有绑定。禁止仅凭邮箱相同认领旧账号。

管理员可搜索用户、按角色或状态筛选、调整角色、停用、恢复或强制下线。变更使目标用户的全部会话失效，记录与变更在同一事务写入。不能管理自己，管理员也无权读取其他人的私人稿件。登录按钮参考 [Vercel](https://vercel.com/login)，通过 shadcn Dialog 在原页面发起。

## 文件与接口

MinIO 复用已有桶，默认 `cvory-avatars`。后端用 `S3_ENDPOINT_URL`、`S3_REGION` 和 `S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` 访问桶内头像，需对头像前缀具有读写权限。服务不建桶、不修改桶策略。浏览器使用 `S3_PUBLIC_BASE_URL` 加对象键读取图片，需提供可访问的头像地址。回环地址仅适用于同机浏览器。打印服务经内部端点读取对应头像，避免容器回环地址问题。游客的内嵌 JPEG 随当前快照提交。

`openapi.json` 是单一 HTTP 契约。构建时生成 TypeScript 类型和 Prisma Client，运行时通过 Ajv 校验请求。Swagger UI 位于 `/api/docs`，ReDoc 位于 `/api/redoc`。前端在 `frontend/` 执行 `pnpm openapi:gen` 从仓库契约生成客户端。联调时可通过 `OPENAPI_SCHEMA_URL` 指定接口文档地址。

## 验证

`pnpm format:check`、`pnpm lint`、`pnpm types:check` 和 `pnpm build && node --test tests/files.test.cjs` 覆盖格式、编码规范、类型、文件转换和可见性。完整 `pnpm test` 还需要 `APP_ENV=test`、独立 PostgreSQL、Redis、可写 MinIO 测试桶和已经运行的前端打印页。显式指定上述地址、桶与测试凭据。浏览器测试要求前端由 `http://127.0.0.1:<端口>` 提供，构建时的 `NEXT_PUBLIC_API_BASE_URL` 需指向测试进程监听的 `http://127.0.0.1:<BACKEND_PORT>/api`，后端测试端口默认 3001。测试替换第三方授权服务，在隔离实例写入虚构账号、简历和头像，不得指向业务库。可参考[后端 CI](../.github/workflows/backend.yml)。
