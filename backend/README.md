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
- `pnpm dev` 编译并监听修改，或执行 `pnpm build` 后运行 `pnpm start`。默认监听 3001，Compose 映射到 4400。前端默认地址为 `http://127.0.0.1:3000`。前端另选端口时同步设置 `FRONTEND_ORIGIN` 和 `FRONTEND_INTERNAL_URL`。当 `FRONTEND_ORIGIN` 指定 `localhost` 或 `127.0.0.1` 时，仅允许同协议、同端口的这两个回环地址互用。其他域名按原配置匹配。
- `/api/health` 检查进程，`/api/health/ready` 检查账号身份字段、平台日志、功能开关、求职相关表列和 Redis。第三方授权、MinIO 和 Chromium 需另行联验。

## 登录与平台管理

邮箱密码可直接注册并登录，无需 GitHub、Google 或邮件服务。邮箱仅作为登录标识，当前不验证邮箱归属，不支持邮件找回密码。密码至少 12 个字符，按 [OWASP 建议](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt) 使用随机盐和 scrypt 存储；登录与注册均有 Redis 限流。相同邮箱已被其他方式使用时不会自动合并账号。第三方已验证邮箱发生冲突时，登录弹窗会提示原登录方式。管理员应独立核验身份后再授予权限，不能仅凭邮箱判断归属。

已有数据库升级前备份并核对结构，由获授权的维护者仅执行缺失列对应的增量 SQL，再运行上节的 Prisma 结构差异检查。空库仍按上节初始化：

```sql
ALTER TABLE "users" ADD COLUMN "password_hash" VARCHAR(255);
ALTER TABLE "users" ADD COLUMN "display_name" VARCHAR(32);
```

登录后通过 `GET /api/auth/me` 读取资料，`PATCH /api/auth/me` 仅接收当前用户的 `display_name`（单行、最多 32 个字符，清空后恢复默认名称）。显示名称不参与登录校验、账号归属或简历正文生成。

1. 在 [GitHub OAuth Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) 和 [Google Web 客户端](https://developers.google.com/identity/openid-connect/openid-connect) 登记回调地址。本机默认 `http://127.0.0.1:3000/auth/callback`，Compose 默认 `http://127.0.0.1:4399/auth/callback`。回调固定使用 FRONTEND_ORIGIN 下的 /auth/callback，须登记这个完整地址。本机 localhost 和 127.0.0.1 共用该登记地址，回调页按 state 首位（L 或 I）在同协议、同端口的两个本机地址间返回发起页所在来源，通过片段传递一次性授权码。线上使用 HTTPS。反向代理日志不要记录回调参数。
2. 后端配置 `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`。密钥只留在服务端。未配置的渠道不显示，接口返回 503。浏览器需允许授权窗口并支持 BroadcastChannel。Redis 6.2+ 保存一次性授权状态和 PKCE 校验值，五分钟过期。每个来源 IP 每分钟最多发起 60 次，反向代理部署注意共享来源地址。
3. 首次注册默认普通用户。使用 Prisma Studio 或受控数据库工具核对用户 ID 和身份。经授权后，在已构建的后端目录执行 `node dist/modules/auth/provision.js bootstrap USER_ID github:123456`。第三方身份替换为实际的 `github:数字ID` 或 `google:sub`；邮箱密码账号使用 `password:USER_ID`。仅在没有管理员且身份匹配时生效，重新登录后从头像菜单进入「平台管理」。
4. 已有库先备份、核对结构差异并经授权应用新增身份字段、平台日志表 `admin_events` 及开关表 `platform_settings`。已存在管理记录表的实例需补齐分类、状态、接口、耗时和索引。旧令牌失效，旧稿件仍归原用户 ID。旧账号没有第三方身份，须独立核验原账号归属和第三方稳定 ID 后，使用 `node dist/modules/auth/provision.js link USER_ID google:SUB` 关联，再由用户登录。命令拒绝覆盖已有绑定。禁止仅凭邮箱相同认领旧账号。

登录按钮参考 [Vercel](https://vercel.com/login)，通过 shadcn Dialog 在原页面发起。`/api/admin/*` 逐次验证会话和管理员角色。写操作在事务内再次校验管理员身份，业务变更和审计记录同时提交。

- **概览**汇总账号、未删除简历、分享和模板分布。导出和失败请求按滚动 24 小时统计。
- **用户**支持搜索、角色与状态筛选、调整角色、停用、恢复和强制下线。变更使目标用户的全部会话失效，不能操作自己。
- **简历**只返回稿件 ID、所有者邮箱、模板、版本、状态和时间。撤销分享校验版本并作废链接。管理权限不包含读取他人稿件标题、正文或分享令牌。
- **日志**支持按分类、结果、时间和关键词检索。成功登录与注册随账号事务记录。其余请求按事件类型在响应完成后尽力记录，写入失败仅告警。只保留路由模板，不记录原始地址、授权参数、请求或响应正文。
- **系统**检查 PostgreSQL、Redis、头像桶和打印页，显示本进程导出队列。头像桶检查需允许 `HeadBucket`，打印页探测只确认可访问。GitHub 和 Google 仅检查凭据是否齐备，真实授权仍需联验。

新用户注册、公开分享、成品导出默认开启。暂停注册后已有用户可登录。暂停分享会阻止新建和读取，仍允许撤销，恢复后未撤销的链接重新可用。暂停导出覆盖游客和账号稿的 PDF、PNG 和 Word。修改开关必须提交当前版本，状态过期返回 409。

## 文件与接口

`POST /api/resumes/import` 接收单个最大 5 MiB 的文件，正文上限 10 万字。网页仅将 DOC、DOCX 交给此接口。DOC 由 antiword（macOS 为 textutil）提取。DOCX 保留表格单元分隔和项目符号，返回 `format` 和 `text`，可识别的局部加粗或链接由可选 `markdown` 提供。仅有一张合适的内嵌页首竖图时，可选 `avatar_url` 携带小于等于 131072 字符的内嵌 JPEG。读取不访问外部链接或向对象存储写入图片。客户端可始终用 `text` 核对原文。网页在本机读取 TXT、Markdown 和文字 PDF，服务继续支持这些格式的既有调用方。

MinIO 复用已有桶，默认 `cvory-avatars`。后端用 `S3_ENDPOINT_URL`、`S3_REGION` 和 `S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` 访问桶内头像，需对头像前缀具有读写权限。服务不建桶、不修改桶策略。浏览器使用 `S3_PUBLIC_BASE_URL` 加对象键读取图片，需提供可访问的头像地址。回环地址仅适用于同机浏览器。打印服务经内部端点读取对应头像，避免容器回环地址问题。游客的内嵌 JPEG 随当前快照提交。

`openapi.json` 是单一 HTTP 契约。构建时生成 TypeScript 类型和 Prisma Client，运行时通过 Ajv 校验请求。Swagger UI 位于 `/api/docs`，ReDoc 位于 `/api/redoc`。前端在 `frontend/` 执行 `pnpm openapi:gen` 从仓库契约生成客户端。联调时可通过 `OPENAPI_SCHEMA_URL` 指定接口文档地址。

## 求职准备与服务边界

`/api/career` 和 `/api/agent` 使用现有账号认证和 [OpenAPI](openapi.json)。主库新增 `resumes.career_origin_id`、`agent_grants` 和 `career_records`。即使暂时关闭辅助，也要先按上文同步数据库结构。Agent 有独立的数据库与密钥。

- `GET /api/career/documents/{resume_id}` 仅返回本人可见正文的选段。创建副本及编辑分别使用 `POST /api/career/copies` 和 `PATCH /api/career/copies/{resume_id}`。主后端检查本人、稿件版本、位置、原句，沿用既有保存逻辑。
- `/api/career/records` 用于机会记录。默认 `CAREER_RETENTION_DAYS=0` 禁止新增留存。配置为 1 至 365 天时仍要按次确认。已保存附件按当时版本过滤不可见内容，取回、移除和删除均检查归属。删除原稿不会连带移除独立副本或已确认留存的快照。浏览器只能提交自述状态，渠道确认只接受已验证适配器的内部调用，当前无真实渠道。
- 更新机会时带 `expected_version` 和 `operation`。`progress` 一起保存状态、下一步、跟进人和时间，改期把原约定追加到 `agreements`。`pause` 只接收暂停标志，`detach` 只移除附件。混合进度与暂停字段会被拒绝。旧版 `remove_attachment` 请求需要更新客户端。
- `POST /api/agent/consents` 重新提取原文并预览脱敏后的资料、接收方、价格和到期时间。多模型策略通过 `policy.models` 返回可选 ID。切换时带上 `model` 重新预览，服务端校验清单并将选择绑定到本次授权。确认时须原样回传预览所得的 `input`。确认后 `POST /api/agent/runs` 返回 202，授权 ID 同时用于幂等。通过 `GET /api/agent/runs` 和单项 GET 找回，单项 DELETE 撤回。服务端先封闭读取和执行权限，再向 Agent 发起清理。后台每 15 秒重试并清除过期授权与机会记录。
- 新登录签发的访问与刷新令牌共用 `sid`，刷新保留该值。授权只属于本次登录，同账号另一次登录不可取回或撤销。既有库需要在切换前比对并更新 `agent_grants.session_id`、对应索引及 `career_records.agreements`。无会话标识的旧令牌需要重新登录，历史空标识授权不能使用，由后台清理。历史记录的旧约定列表初始为空，已有约定保留。
- `match` 和 `tailor` 都返回 `assessment`。仅免费本地策略 `policy.local_writing` 允许 `tailor`。共写须有本人选段与岗位要求，允许另附已核实的 `supplement`。授权摘要覆盖全部输入。岗位要求最多 600 字符，补充最多 300 字符，单行选段和补充合计最多 598 字符，另受模型字节上限约束。共写结果单独带 `greeting` 和 `interview_question`。普通改写忽略岗位要求。
- 悬浮助手复用上述授权。页面指令 `navigate` 只允许 `context`，`source` 传空字符串，不关联稿件。仅此能力可以返回受限的 `candidate.action`。云稿选区在原有 `target`、`resume_id` 和 `expected_version` 上增加成对的 `range_start` 与 `range_end`，表示以去除首尾空白的片段为基准的 UTF-16 左闭右开范围。前端确认替换后仍走现有简历保存接口。
- 配置 `AGENT_SERVICE_URL` 及与 Agent 一致的 `AGENT_INTERNAL_SECRET`。Worker 通过 `POST /api/internal/agent/authorization` 核验当前授权。内部端点只使用短期服务凭证。模型密钥和临时正文密钥均不进入主后端或浏览器。详见[Agent 运行说明](../agent/README.md)。

### 在隔离环境联验

在仓库根目录按需执行以下命令。先按各服务说明安装依赖与 Playwright Chromium，准备 Node.js 24、pnpm 12、PostgreSQL 命令行工具、Redis、MinIO、rsync 和 curl。以普通用户执行，脚本复制当前源码及依赖到临时目录，隔离构建与数据库，动态分配回环端口。后两项使用本机 Ollama 已安装的 `qwen3:1.7b`，先校验签名策略和零费用。脚本不会下载模型。

```sh
bash backend/tests/career-stack.sh --offline
bash backend/tests/career-stack.sh --ollama
bash backend/tests/career-stack.sh --serve
```

`--offline` 运行主后端常规回归，再用 `tests/recovery.sh` 在临时库核对备份恢复和结构漂移，不调用真实模型。`--ollama` 对虚构样例运行真实 Pi 和双端 Chromium。`--serve` 打印独立站点地址，打开该站点的 `/career` 可用虚构账号手动体验，按 Ctrl+C 停止。退出时清理临时服务与资料，显式指定的截图目录保留。测试环境不接入外部招聘渠道、收费模型或真实 Kafka。

也可以自行准备环境。使用一次性回环测试库、Redis、MinIO 和前端构建执行 `pnpm test`。常规回归包含双账号授权、模拟回执、双端编辑和关闭模型的浏览器路径。另设真实本地模型联验，须先启动该隔离环境的前端、主后端、Agent API、Worker 和 Ollama。使用虚构账号并设置 `APP_ENV=test`、`BACKEND_PORT`、`FRONTEND_INTERNAL_URL` 及 `CAREER_RETENTION_DAYS=30`。前端构建时的 `NEXT_PUBLIC_API_BASE_URL` 应指向相同主后端。在 backend 目录执行 `node --test tests/career.live.cjs`。该用例先核对免费本机 `qwen3:1.7b` 策略，再确认调用。设置 `CAREER_CAPTURE_DIR` 可将虚构样例截图写到已有本机目录。

## 验证

`pnpm format:check`、`pnpm lint`、`pnpm types:check` 和 `pnpm build && node --test tests/files.test.cjs` 覆盖格式、编码规范、类型、文件转换和可见性。完整 `pnpm test` 还需要 `APP_ENV=test`、独立 PostgreSQL、Redis、可写 MinIO 测试桶和已经运行的前端打印页。显式指定上述地址、桶与测试凭据。浏览器测试要求前端由 `http://127.0.0.1:<端口>` 提供，构建时的 `NEXT_PUBLIC_API_BASE_URL` 需指向测试进程监听的 `http://127.0.0.1:<BACKEND_PORT>/api`，后端测试端口默认 3001。测试替换第三方授权服务，在隔离实例写入虚构账号、简历和头像，不得指向业务库。可参考[后端 CI](../.github/workflows/backend.yml)。

## Kafka 与导出验证

渲染指标默认启用，复用宿主机 Kafka。本机运行默认连接 `127.0.0.1:9092`，Compose 默认连接 `host.docker.internal:19093`。仅在地址不同时覆盖 `KAFKA_BROKERS`，多地址用逗号分隔。首次订阅或发送时允许 Kafka 自动创建 `cvory.render.metrics`。新主题元数据尚未就绪时，消费者在 100、300、900 毫秒后依次重试订阅，耗尽后按 30 秒间隔重连。禁止自动建主题的集群需提前创建并授权读写主题与消费组。客户端使用明文连接，未配置 TLS 或 SASL，不要连接公网或要求认证的集群。后端默认运行消费组 `cvory-render-stats`。Redis 按 UTC 整点累计当前小时成功与失败数，写入后保留两小时。后台的 Kafka 检查依据消费组加入与心跳，不能证明每条消息均已送达。

每次通过导出开关检查后，渲染结束时异步发送 JSON。只包含格式 `format`、渲染状态码 `status`、含等待的总耗时 `duration_ms`、接收任务前占用的名额 `running` 和等待数 `queued`。不含身份、正文、文件名和分享信息。指标允许丢失或重复，不能用作业务回执。最多保留 32 个在途发送，失败后暂停发送约 30 秒。地址为空时使用默认地址。

在上述一次性测试环境中执行 `pnpm build` 后运行 `node --test tests/render-load.cjs`。数据库名须以 `_test` 结尾，渲染并发保持 2。测试会创建虚构用户及 50 份长稿，使用独立库并在验证后随环境回收。比较空闲与繁忙时的保存 P95、队列恢复及列表读取耗时。Node 峰值内存不包含 Chromium。在同一隔离环境中设置 `KAFKA_BROKERS` 指向本机测试代理，运行 `node --test tests/kafka.cjs`，验证单实例聚合、第二个实例加入与退出后的消费和代理不可达时的 PDF 下载。隔离容器暴露 cgroup 的 `memory.peak` 时，压测会额外输出整个控制组的峰值字节数。请使用新建的独立容器，避免混入此前任务的用量。

完整测试写入虚构数据后，在独立回环库 `cvory_test` 运行 `bash tests/recovery.sh`。本地使用 PostgreSQL 命令行工具，CI 通过 `PG_TEST_CONTAINER` 使用测试容器。脚本恢复到临时库，对比账号标识、稿件、分享、认领、授权和机会记录，仅在临时库制造结构差异，退出时移除临时库。

[KafkaJS](https://github.com/tulios/kafkajs) 采用 MIT 许可。[本地补丁](patches/kafkajs.patch)让空队列跳过定时器调度，由 pnpm 安装时应用。升级依赖时执行 `node --test tests/render-metrics.test.cjs`，确认上游已修复后移除补丁。
