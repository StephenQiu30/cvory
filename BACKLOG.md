# 简序产品实施状态与执行顺序

首版需求已确认，设计、PRD 和执行计划已按最终基线（**Next.js 16 + FastAPI 纯 ORM + Playwright PDF + PostgreSQL JSONB 乐观锁**）完成统一。任务定义、依赖与退出条件见[执行计划](workspace/content/plan/01-在线简历制作执行计划.md)。

## 推荐执行顺序（M1 → M2 → M3）

按依赖关系从底层契约到上层联验依次推进：

1. **M1 · 基线验证与 PDF 链路就绪**
   - **第 1 步（`T-CV-01`）**：固定三款模板（`classic-single` / `compact-single` / `chinese-letter`）预设参数、五类排版档位与一页/两页/连续中文测试 JSON 样例。
   - **第 2 步（`T-CV-02`）**：验证后端 `ruff` / `pyright` / `pytest` 与纯 SQLAlchemy 2.0 ORM 约束；确认 `backend/Dockerfile` 思源黑体/宋体（OFL）及 Playwright 渲染 A4 PDF（支持已登录稿件与游客快照）。
2. **M2 · 前端核心路由与本地制作闭环**
   - **第 3 步（`T-CV-03`）**：打磨 `/` 模板库、三款纸样对比卡、放大 Dialog 与 390px 窄屏交互。
   - **第 4 步（`T-CV-04`）**：补齐 `/resume/[id]` 路由，完善三栏编辑器（10 种预设 + `custom` 自定义模块、动态字段 `custom_fields`、Tiptap/Markdown 互转、头像上传裁剪、JSON 导入导出、本机草稿）。
   - **第 5 步（`T-CV-09`）**：完善模块显隐/排序（含 `@dnd-kit` 拖拽）、条目排序与五类 `style_overrides` 逐项继承/恢复默认，并将 `ResumePaper` 数据层与模板皮肤层解耦。
   - **第 6 步（`T-CV-05`）**：补齐 `/share/[token]` 只读分享页与 `/print/[id]` 纯净打印页，接通纸面点击定位、打印 CSS 隔离与三款共六份 A4 PDF 下载核对。
3. **M3 · 账号同步、岗位多稿与发布联验**
   - **第 7 步（`T-CV-07`）**：运行 `pnpm openapi:gen` 生成 `frontend/src/api/`（基于 `src/lib/request.ts`），联调 163 邮箱 OTP 登录、JWT 自动续期、防抖保存与 `409 Conflict` 乐观锁冲突弹窗（覆盖云端 / 拉取最新版 / 另存副本）。
   - **第 8 步（`T-CV-08`）**：完善 `/resumes` 账号多稿管理、游客单稿幂等认领（`ResumeClaim`）、复制/改名/只读分享开关与删除确认。
   - **第 9 步（`T-CV-06`）**：在 Docker Compose 候选环境执行全量 11 项 `CASE-CV-01` ~ `CASE-CV-11` 验收、真机中文复制与账号隔离评审。

## 工作项实施状态

| 顺序 | 阶段 | 工作项 | 前置依赖 | 当前状态 | 下一项可核对的产物 |
| --- | --- | --- | --- | --- | --- |
| 1 | M1 | T-CV-01 设计交接与样张 | 已确认基线 | 待核对 | 三款纸样基线、五类排版档位参数与固定测试 JSON 样例 |
| 2 | M1 | T-CV-02 PDF 路线验证 | T-CV-01 | 进行中 | FastAPI + Playwright 打印 `/print/:id` 的一页、两页及连续中文 A4 PDF、容器中文字体与并发限流验证 |
| 3 | M2 | T-CV-03 模板入口与纸样 | T-CV-01 | 进行中 | 可通过键盘和 390px 手机选用的模板页与放大对比 Dialog |
| 4 | M2 | T-CV-04 在线编辑与草稿 | T-CV-01、T-CV-03 | 进行中 | `/resume/[id]` 完整编辑器（10 种预设与 `custom` 模块、头像上传、Tiptap/Markdown、JSON 导入导出） |
| 5 | M2 | T-CV-09 自定义与排版 | T-CV-02、T-CV-04 | 进行中 | 模块显隐拖拽排序、动态字段、五类个人排版覆盖及跨页 PDF 对照 |
| 6 | M2 | T-CV-05 预览、分享与下载 | T-CV-02、T-CV-03、T-CV-04 | 待实施 | `/share/[token]` 只读分享页、`/print/[id]` 打印页及三款共六份通过核对的 A4 PDF |
| 7 | M3 | T-CV-07 身份与跨设备同步 | T-CV-04 | 进行中 | `@umijs/openapi` 接线、163 邮箱 OTP、防抖保存与 `409` 乐观锁冲突弹窗验证 |
| 8 | M3 | T-CV-08 岗位多稿与认领 | T-CV-04、T-CV-07 | 进行中 | `/resumes` 账号多稿管理、游客单稿幂等认领和独立复制稿 |
| 9 | M3 | T-CV-06 联验与发布评审 | M1、M2、M3 全项 | 待实施 | Docker Compose 候选版全量 11 项 CASE 验收记录与独立任务结果 |
