# 简序 CVory 前端

在本目录运行 `pnpm install`，然后运行 `pnpm dev --hostname 127.0.0.1 --port 4396`。打开 [本机首页](http://127.0.0.1:4396/)。导入及下载成品需要启动项目 FastAPI，并将 `FRONTEND_ORIGIN`、`FRONTEND_INTERNAL_URL` 对应到前端的实际地址。

## 公开首页与检索

默认本地运行，无需填写域名。打开首页、三款模板详情、`/robots.txt`、`/sitemap.xml` 和 `/llms.txt` 可在本机检查抓取结果。公开页面的规范网址和分享卡片地址跟随当前回环地址及端口，本地页面带有 `noindex`。

对外发布时，在运行前端的环境或本目录的 `.env.local` 设置 `SITE_URL` 为实际 HTTPS 根地址，再重启服务。Compose 从仓库根目录的 `.env` 读取该项。首页和模板详情使用同一地址生成 canonical、Open Graph、JSON-LD 和网站地图。我的简历、编辑、分享和打印页面始终标记为禁止收录。

公开问答写在 `src/lib/site/content.ts`，模板名和场景取自 `src/lib/templates/presets.ts`。修改示例内容或模板排版后，使用示例稿和三款模板各导出一页 PNG，更新 `public/templates` 中的 WebP 缩略图及 `public/brand/share.png`。详情页放大纸样和编辑器共用实时纸面组件。

启动服务后运行 `node --test e2e/public-site.test.mjs` 可验收公开目录、分享卡和禁止索引规则。测试其他端口用 `TEST_BASE_URL`，验证正式配置时同时传入 `TEST_CANONICAL_ORIGIN` 与 `TEST_INDEXABLE=true`。
