# 简序 · CVory

简序面向想免费挑选极简模板、专心填写个人简历的人。

[进入项目知识库](workspace/content/index.mdx) · [阅读已确认需求](workspace/content/requirement/01-极简简历制作需求.md)

## 求职准备

从「我的简历」进入 `/career`，按岗位核对经历、准备独立副本与联系消息、跟进机会、练习面试和比较录用条件。手动路径无需模型。启用可选的 Pi 服务后，每次辅助都需本人确认，最终申请由本人发送。

[使用说明](frontend/README.md#求职准备) · [本地 Ollama 与服务配置](agent/README.md) · [实施与验证记录](workspace/content/plan/04-求职全旅程辅助实施计划.md)

在「方向」或「经历与岗位」打开[岗位筛选](frontend/README.md#岗位筛选与投递清单)，可以粘贴有权使用的 BOSS 直聘岗位摘要，按职位、城市、技能、薪资等条件比较，再逐岗准备材料并补记结果。默认不会访问招聘平台。单岗操作、定时同步和有限批次需要[另行授权的渠道服务](backend/README.md#boss-直聘渠道)，真实投递尚待平台联验。[五阶段验证记录](workspace/content/plan/06-BOSS直聘岗位筛选与投递实施计划.md)

## 参与贡献

欢迎通过 Issue 反馈使用问题，通过 Pull Request 贡献代码与文档。

[贡献指南](CONTRIBUTING.md) · [开发与服务规范](PROJECT.md) · [产品前端运行说明](frontend/README.md)

## 开源协议

简序的原创代码与文档采用 [MIT License](LICENSE)。第三方依赖、引用的截图与素材保留各自的版权与许可条款。

## 使用 Docker Compose 统一启动

从仓库根目录运行。先参考 [环境变量示例](.env.example) 在根目录配置 `.env`（PostgreSQL、Redis、Kafka、GitHub 与 Google OAuth、MinIO，替换 JWT 示例密钥；如需加速容器构建可设置 `NPM_REGISTRY=https://registry.npmmirror.com`）。首次启动前按[后端运行说明](backend/README.md)核对数据库结构，空库需先初始化。

```sh
# 统一构建并启动全部服务（自动清理旧孤儿容器并等待健康检查通过）
docker compose up -d --build --remove-orphans --wait

# 查看运行状态与实时日志
docker compose ps
docker compose logs -f

# 停止并移除容器
docker compose down
```

| 服务 | 本机入口 |
| --- | --- |
| `cvory-frontend` | [简序产品](http://127.0.0.1:4399/) |
| `cvory-backend` | [API 文档](http://127.0.0.1:4400/api/docs) |
| `cvory-workspace` | [知识库](http://127.0.0.1:4401/docs) |

仅启动知识库时使用以下命令。

```sh
docker compose up -d --build --wait cvory-workspace
```

[打开本机知识库](http://127.0.0.1:4401/docs) · [服务与开发说明](workspace/README.md)
