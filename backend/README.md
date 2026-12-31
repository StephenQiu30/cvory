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

## BOSS 直聘渠道

默认只提供[本页筛选、材料准备和本人补记](../frontend/README.md#岗位筛选与投递清单)。自动执行需要具备求职端许可的渠道服务。这里定义的是简序与接入服务之间的协议，未取得可直接用于 BOSS 求职者账号的官方接口、沙箱或授权。不要填写招聘网站地址、个人密码或浏览器 Cookie。

### 启用与数据边界

- 主库按 [Prisma 模型](prisma/schema.prisma) 新增 `boss_connections`、`boss_postings`、`boss_batches`、`boss_attempts`、`boss_notices`、`boss_events`。`career_records` 增加可空的 `manual_action` 与 `acted_at`。旧记录没有发生时间时保持未知。只为新建隔离空库执行初始化。升级已有库先备份并核对结构差异，经授权应用增量后检查 `/api/health/ready`。就绪探针不验证平台许可。
- `CAREER_RETENTION_DAYS` 为 0 时不允许新增账号留存和渠道授权。启用范围为 1 至 365 天。本人确认后从授权时刻计算清理日。授权期限不得超过清理日及渠道许可。缩短保留政策时停止原授权的执行。原有留存仍按确认时的期限到期清理，可提前撤销并删除。
- `BOSS_CHANNEL_MODE=off` 关闭渠道调用。`sandbox` 表示模拟或获准的测试环境。`authorized` 仅用于已获正式许可且完成相应能力联验的服务。环境和接入地址随授权固定，切换后旧授权仅供查看和清理，模拟记录保留原标识。
- `BOSS_ADAPTER_URL` 为服务端 HTTPS 基址，不含查询、账号、密码或片段，不跟随重定向。仅在 `APP_ENV=test` 且 `sandbox` 时允许使用 `http://127.0.0.1` 的测试端口。`BOSS_ADAPTER_TOKEN` 是独立的服务间令牌，至少 32 字符。凭据仅注入主后端，不交给浏览器、Agent 和 Kafka。
- `BOSS_CHANNEL_SCOPES` 默认 `read`，按实际许可用逗号分隔。可选 `open`、`request`、`send`、`verify`、`schedule`、`batch`。开聊、请求、发送都另需查证能力。请求会自动交付时同时要求发送能力。新增能力不会自动追加到用户授权。`batch` 还需配置 `KAFKA_BROKERS` 并验证队列可达。
- `/api/career/records` 中 `prepared` 对应 `none` 或 `contacted`，`reported` 对应 `submitted`，`pending` 对应 `uncertain`。`acted_at` 可选且不得晚于当前时间。手记没有创建平台回执的权限。附件快照和简历母稿独立管理。

### 调用顺序

前端使用 [OpenAPI](openapi.json) 的 `/api/career/boss`，所有请求按当前账号鉴权。GET 返回本人的授权、日程、岗位与操作记录。其余操作均为同一路径下的 POST。

| 操作 | 校验和效果 |
| --- | --- |
| `offer`、`grant` | 核实渠道侧已完成的本人绑定。展示可选能力，确认政策指纹、权限、截止时间及留存期。简序不代理平台登录 |
| `sync`、`schedule` | 同步只发职位、职责和工作地。其余条件经同意留在主库。每页和游标一并提交。每次最多 10 页，每页最多 100 条。未完时可续读，未再次返回的旧岗保留为历史快照。日程使用最近确认的同版规则和 IANA 时区，不会产生投递 |
| `review`、`submit` | 只允许最近完整同步、仍在招、进入优先组的岗位。执行前重新核对授权、岗位版本、收件人、消息或文件映射、历史、费用与有效期。立即办理一项，或按逐项确认的清单提交 1 至 50 项。重试同一请求必须复用原 `request_id` 和内容 |
| `verify` | 查询本人已开始的原尝试。断网、状态未知或证据冲突时保留原编号，禁止重新提交代替查询 |
| `control` | `pause`、`resume` 控制未开始动作和日程。`cancel` 只取消指定未开始的批次项。`stop_schedule` 仅停定时查询。`revoke` 终止本次授权，平台侧权限另行管理。`erase` 需先撤销，级联清除本地渠道资料，不撤回已送出的消息 |

### 规则、观察与原记录核对

- `matching.ts` 是筛选规则 v2 的来源。`schedule.ts` 计算指定时区内严格早于截止时间的下一次筛选。修改后在前端运行 `pnpm rules:gen`。浏览器扩展在构建时单独读取筛选源码。旧规则对应的日程须重新同步，新条件不会自动延续旧授权。
- `BossFilters` 的可选经验、学历、公司、活跃、沟通状态和薪资偏好仅参与比较。对渠道检索只传标题、技能、城市。页面确认日程时附上 `first_run`。后端在取得锁后复算，预览过期返回 409，需重新核对。
- 经本人同意留存的 `CareerPacket.boss_target` 只有岗位编号和来源，不能签发 `BossReceipt`。本人标记同一编号已投、结果未知或有正式记录时暂停重投，已沟通仅拦重复开聊。预览、提交和执行前检查当前账号未过期的跟进。独立网页观察默认只在简序当前页展示，后端看不到离线扩展的其他记录。
- 现有库升级前备份并只读核对 `pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`。先在独立库验证恢复、回滚和增量方案。按实际差异确认新增对象，保留历史未知时间，不在有数据的库执行重置。

### 渠道服务协议

[接入客户端](src/modules/career/boss/adapter.ts) 向基址下的 `/v1/boss/{operation}` 以 JSON 发起 POST，带 `Authorization: Bearer` 与 `X-CVory-Mode`，8 秒超时，响应不超过 2 MiB。回复必须满足 [OpenAPI 组件](openapi.json) 对应的结构和枚举。各请求都有简序用户标识 `subject`，除首次核实外还带渠道账号 `account_id`。接入方应校验真实主体、许可和有效期，并在实际写入处原子核对动作和版本。

| operation | 输入与责任 | 成功返回 |
| --- | --- | --- |
| `binding` | 按本人已在渠道完成的绑定核对 `subject`。账号标识必须稳定。授权政策或披露范围变化时更新 `policy_version` | `BossBinding`，含主体、账号、展示名、能力、到期时间、政策版本 |
| `search` | `query.roles`、`query.skills`、`query.cities`、`cursor`、`scheduled`。返回许可范围内的岗位摘要，显式标记已下架和来源版本 | `BossPage`，含账号、岗位列表和下一游标，空游标表示完成 |
| `inspect` | 按岗位、收件人、动作、可见快照摘要和后台标记，只读核对历史、问候效果、接收条件、文件映射、费用和稳定的报价失效时间。无法核实应拒绝，禁止回显来代替实际核对 | `BossInspection`，金额以人民币分计。附件摘要为可见快照经对象键递归排序、序列化 JSON 后的 SHA-256，数组保持顺序 |
| `act` | 仅执行 `attempt_id` 对应的已确认动作。核对截止、后台标记、岗位及来源版本、收件人、消息、问候、文件及版本、自动交付与费用上限。接入服务需据此幂等，不能额外发送 | `BossResult`，包含原尝试及渠道事件。单独的 HTTP 成功无送达含义 |
| `verify` | 查询原 `attempt_id`，不得发起新的操作。查无证据时返回空事件列表 | `BossResult`，每条 `BossEvent` 绑定账号、尝试、岗位及来源版本、收件人、动作、文件及版本、事件标识与发生时间 |

### 执行、停用和验证

主库事务保存不可扩充的批次、尝试和发件箱，独立 Kafka 主题 `cvory.career.boss.attempts.v1` 只传通知 UUID。消费组 `cvory-boss-dispatch-v1` 回主库读取目标、版本和租约。调用前原子预留次数及金额，登记开始后只查证，不自动再发。预留不代表实际扣费。仅收到请求受理、已读或回复均不能代替指定附件已发。主后端在渠道关闭时仍清理到期记录。

异常时先暂停受影响授权，或在所有实例收缩 `BOSS_CHANNEL_SCOPES` 至 `read,verify` 以停止外发并保留已获准的查证。需要完全停止时设置 `BOSS_CHANNEL_MODE=off` 并重新加载后端。逐项检查原尝试、渠道证据与费用，撤销或取消待办后再恢复。禁止通过重置消费组或删除原记录来重试未知写入。应用回退应保留可核实的原数据。

在仓库根目录使用 `bash backend/tests/career-stack.sh --offline` 运行临时主库、Redis、MinIO、网页、回环渠道替身和恢复检查。另用 `--ollama` 跑免费本机模型。已有专用回环测试栈和正常打印页时，在后端执行 `BOSS_KAFKA_TEST=1 pnpm test` 额外检查真实测试队列，再执行 `node --test tests/kafka.cjs` 和 `bash tests/recovery.sh`。必须指向隔离的 `cvory_test` 和独立测试 Broker。测试替身只使用虚构内容，结果不能用作真实平台联验证明。

### 本机演练

使用 Node.js 24，安装前后端依赖，以及 PostgreSQL 命令行、Redis、MinIO、rsync、curl 与 Docker。Docker 本地需已有 `apache/kafka:4.4.0` 或 `apache/kafka:4.1.1`。在仓库根目录选择一种方式。

- `bash backend/tests/career-stack.sh --boss` 在随机回环端口启动可交互的模拟环境。按终端显示的地址打开求职准备，注册虚构账号。可以创建一份虚构简历，填写「后端、服务端」「Java、Go、Golang」「杭州、上海」、最低月薪 25K、排除「外包、驻场」，偏好 Kafka。应用条件后连接标有「模拟环境」的渠道。选择需要演练的能力并同步。应有 12 个岗位，其中优先看 3 个。模拟接收方会同意附件请求，随后才能单独确认发送。用 Ctrl+C 结束并清理。
- `bash backend/tests/career-stack.sh --boss-check` 自动验证上述环境。它从 HTTP 注册虚构账号，取得模拟附件接收同意，按实际时间窗口等待 Kafka 执行，再等待下一次定时筛选，核对重复提交和独立查证后撤权并清理。无需登录任何招聘平台。

两种方式都只绑定本机，使用单独的数据目录和 Kafka 容器。测试适配器仅模拟简历映射及接收条件，不验证第三方平台真实接口。请勿输入真实简历、渠道凭据或联系方式。
