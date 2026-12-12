---
title: 部署與 CI/CD
description: 單一 Cloudflare Worker 的部署形狀、建置組裝流程與 GitHub Actions CI/CD。
sidebar:
  order: 6
---

WannaLive 用一個 Cloudflare Worker（`wannalive`，位於 `apps/api`）提供整個網域 `wannalive.yijiun.com`。決策脈絡見 [ADR 0003](/docs/tech/adr/0003-single-worker/)。

## 路徑對應

| 路徑 | 內容 | 來源 |
|---|---|---|
| `/`、`/en/` | 產品網站 | `apps/site`（Astro） |
| `/app/` | 登入後的 App，HashRouter，例如 `/app/#/timeline` | `apps/site` 內的 React SPA |
| `/docs/` | 文件網站 | `apps/docs`（Starlight，base `/docs`） |
| `/api/*` | API | `apps/api`（Hono） |

`apps/api/wrangler.jsonc` 的 `assets` 設定：

- `directory`：`../../dist/public`
- `binding`：`ASSETS`
- `not_found_handling`：`404-page`
- `run_worker_first`：`["/api/*"]`，只有 API 請求先進 Worker 程式，其他路徑直接由靜態檔案回應。

## Bindings 與資源

| Binding | 資源 |
|---|---|
| `DB` | D1 `wannalive-db`，migrations 在 `migrations` 目錄 |
| `UPLOADS` | R2 `wannalive-uploads` |
| `AI` | Workers AI |
| `ASSETS` | static assets（`dist/public`） |

其他設定：`compatibility_date` `2026-12-01`、`compatibility_flags: ["nodejs_compat"]`、排程觸發 `*/15 * * * *`（產生提醒並清理過期資料，見[系統架構](/docs/tech/architecture/#排程工作)）、`observability.enabled: true`。網域以 `custom_domain` 路由綁定。

## 建置與組裝

```mermaid
flowchart LR
  site["apps/site<br/>astro build"] --> sdist["apps/site/dist"]
  docs["apps/docs<br/>sync-content + astro build"] --> ddist["apps/docs/dist"]
  sdist --> asm["scripts/assemble.mjs"]
  ddist --> asm
  asm --> pub["dist/public<br/>docs 放在 dist/public/docs"]
  pub --> deploy["wrangler deploy<br/>apps/api"]
  deploy --> cf["Cloudflare<br/>wannalive.yijiun.com"]
```

文字版：

1. `pnpm build` 先執行 `turbo run build`，建置各 app 與套件。文件網站建置前，`apps/docs/scripts/sync-content.mjs` 會把 `docs/` 的 Markdown 原稿同步進 Starlight。
2. 接著執行 `node scripts/assemble.mjs`：清空 `dist/public`，把 `apps/site/dist` 複製進去，再把 `apps/docs/dist` 複製到 `dist/public/docs`。
3. `pnpm deploy` 等於 `pnpm build` 加上 `pnpm --filter @wannalive/api run deploy`，由 `apps/api` 以 Wrangler 部署 Worker 與 `dist/public`。

本機部署：

```sh
pnpm install
pnpm deploy
```

## 資料庫 migration

`apps/api/package.json` 提供以下指令：

| 指令 | 作用 |
|---|---|
| `pnpm --filter @wannalive/api run db:generate` | 以 `drizzle-kit generate` 從 schema 產生 migration |
| `pnpm --filter @wannalive/api run db:migrate:local` | 套用到本機 D1 |
| `pnpm --filter @wannalive/api run db:migrate:remote` | 套用到遠端 `wannalive-db` |

## CI/CD

`.github/workflows/ci.yml` 定義一個 workflow `CI`，在每個 pull request 與推上 `main` 時執行。同一個 ref 有新的執行時，會取消還在跑的舊執行。`main` 永遠可以部署，推上 `main` 就自動部署到 `wannalive.yijiun.com`。

```mermaid
flowchart LR
  pr["Pull request"] --> check["check job<br/>commitlint、lint、typecheck<br/>test、UTC+14 test<br/>coverage、build"]
  check -->|"通過後 squash merge"| main["main"]
  main --> check2["check job<br/>上傳 dist/public"]
  check2 --> deploy["deploy job<br/>D1 migration<br/>wrangler deploy"]
  deploy --> cf["Cloudflare Worker"]
```

文字版：

1. `check` job 在 Ubuntu 上以 Node.js 24 與 pnpm 執行 `pnpm install --frozen-lockfile`，接著依序執行：
   - 只在 pull request：`pnpm exec commitlint` 檢查 PR 範圍內的 commit message 是否符合 Conventional Commits。
   - `pnpm lint`、`pnpm typecheck`、`pnpm test`。
   - 以 `TZ=Pacific/Kiritimati`（UTC+14）再跑一次 `pnpm --filter @wannalive/site test`，確認 App 在遠離 UTC 的時區也正確。
   - `pnpm coverage --min 85`，覆蓋率要在 85% 以上。
   - `pnpm build`。推上 `main` 時，把 `dist/public` 上傳成 artifact `public`。
2. PR 全部檢查通過後，一律 squash merge 進 `main`。
3. `deploy` job 只在推上 `main` 且 `check` 通過後執行，使用 GitHub 的 `production` environment：
   1. 下載 artifact `public` 到 `dist/public`，不重新建置。
   2. 在 `apps/api` 執行 `pnpm exec wrangler d1 migrations apply wannalive-db --remote`，套用 D1 migration。
   3. 在 `apps/api` 執行 `pnpm exec wrangler deploy`，部署 Worker 與靜態檔案。

兩個 Wrangler 步驟都從 GitHub Actions secret `CLOUDFLARE_API_TOKEN` 取得 Cloudflare API token。

祕密（例如 Cloudflare API token）只放在 GitHub Actions secret 或 Workers secret，不進 repo。
