# 简序 · CVory

简序面向想免费挑选极简模板、专心填写个人简历的人。

[进入项目知识库](workspace/content/index.mdx) · [阅读已确认需求](workspace/content/requirement/01-极简简历制作需求.md)

## 参与贡献

欢迎通过 Issue 反馈使用问题，通过 Pull Request 贡献代码与文档。

[贡献指南](CONTRIBUTING.md) · [开发与服务规范](PROJECT.md) · [产品前端运行说明](frontend/README.md)

## 开源协议

简序的原创代码与文档采用 [MIT License](LICENSE)。第三方依赖、引用的截图与素材保留各自的版权与许可条款。

## 使用 Docker Compose

从仓库根目录运行。先参考 [环境变量示例](.env.example) 配置所用的 PostgreSQL、Redis、SMTP 与 MinIO。替换 JWT 示例密钥。首次启动前按[后端运行说明](backend/README.md)核对数据库结构，空库需先初始化。

```sh
docker compose up -d --build --wait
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
