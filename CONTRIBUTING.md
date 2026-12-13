# 参与简序开发

欢迎贡献代码、修正知识库或报告问题。提交前可在 GitHub Issues 搜索已有讨论。报告问题时附应用版本或提交号、复现步骤、预期与实际结果。界面问题注明浏览器和屏幕宽度，并用虚构简历作为样例。

[GitHub Issues](https://github.com/StephenQiu30/cvory/issues) · [项目规范](PROJECT.md) · [知识库](workspace/content/index.mdx)

## 分支与审查

1. 从最新的 `main` 创建主题分支。外部贡献者可先 Fork，再从自己的分支向上游 `main` 提交 Pull Request。
2. 一份 PR 聚焦一个问题。按职责修改对应服务，共享接口从后端 OpenAPI 定义和前端生成配置更新。影响操作方式、接口或运行配置时，同步更新相关说明。
3. 提交前核对 diff，暂存本次任务的文件。凭据、`.env`、个人简历、本机数据、日志和构建产物留在本地。第三方代码或素材附来源和授权信息。
4. 在 PR 中说明改动原因、影响范围、验证命令和实际结果。界面变更附桌面和手机截图。关联 Issue、已知限制或所需外部服务可一并说明。

## 提交格式

使用 `type(scope): 中文说明`。`scope` 用小写英文业务模块或工程领域名，例如 `auth`、`frontend`、`backend`、`workspace`、`contract` 和 `ci`。标题写具体变更，正文需要时写明原因、影响和验证结果。

| 类型 | 用途 |
| --- | --- |
| `feat` | 增加用户可用的能力 |
| `fix` | 修复已存在的行为 |
| `impl` | 落实已有设计或接通服务 |
| `refactor` | 调整结构，保持外部行为 |
| `test` | 新增或调整测试 |
| `docs` | 更新文档和协作规范 |
| `chore` | 维护构建、依赖或配置 |

```text
fix(import): 保留可编辑的项目经历
test(export): 验证 Word 列表的段落样式
docs(workspace): 更新账号续写说明
```

## 验证改动

按修改范围执行对应命令。交互变更在实际页面核对桌面和手机。涉及简历数据时，使用虚构内容检查导入、保存和导出。需要邮箱、对象存储或双设备联调时，在 PR 里记录已验证的环境和待验证条件。

| 目录 | 检查 |
| --- | --- |
| `frontend/` | `pnpm lint`、`pnpm types:check`、`pnpm test`、`pnpm build` |
| `backend/` | `pnpm format:check`、`pnpm lint`、`pnpm types:check`、`pnpm build && node --test tests/files.test.cjs`、[隔离环境](backend/README.md)中的 `pnpm test` |
| `workspace/` | `pnpm lint`、`pnpm types:check`、`pnpm format:check`、`pnpm build` |

[前端启动](frontend/README.md) · [知识库启动](workspace/README.md) · [MIT License](LICENSE)
