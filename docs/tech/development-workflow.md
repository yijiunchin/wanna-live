---
title: 開發流程
description: monorepo 指令、git worktree 並行開發、Conventional Commits 與文件工具。
sidebar:
  order: 7
---

## Monorepo 結構

pnpm workspace 包含 `apps/*` 與 `packages/*`，用 Turborepo 協調任務。

| 路徑 | 內容 |
|---|---|
| `apps/site` | 產品網站與 App（Astro + React） |
| `apps/docs` | 文件網站（Astro Starlight，部署於 `/docs`） |
| `apps/api` | Cloudflare Worker（Hono、D1、R2、Workers AI） |
| `packages/brand` | 設計 token 與 Logo |
| `packages/care` | 照護領域型別與小盧（化名）去識別化種子資料 |
| `packages/finance` | 治療費用模型；`reference/` 是舊版 R 模型，作為驗證答案 |
| `docs/` | Markdown 原稿（`user/`、`tech/`、`glossary.json`） |

跨套件介面一律以 `CONTRACT.md` 為準。

## 常用指令

| 指令 | 作用 |
|---|---|
| `pnpm install` | 安裝依賴 |
| `pnpm dev` | `turbo run dev`，啟動各 app 的開發伺服器，見[本機開發](#本機開發) |
| `pnpm build` | `turbo run build`，再執行 `scripts/assemble.mjs` 組出 `dist/public` |
| `pnpm test` | `turbo run test` |
| `pnpm typecheck` | `turbo run typecheck` |
| `pnpm lint` | `turbo run lint` |
| `pnpm deploy` | 建置後由 `apps/api` 部署 Worker |
| `pnpm --filter @wannalive/docs build` | 只建置文件網站 |

## 本機開發

需要 Node.js 與 pnpm（版本見根目錄 `package.json` 的 `packageManager`）。先在 repo 根目錄執行 `pnpm install`。依要看的內容，選一種方式啟動。

### 只看網站畫面（最快）

```sh
pnpm --filter @wannalive/site dev
```

打開 <http://localhost:4321/app/>，選一個示範身分進入。

這個開發伺服器沒有接 API。網站打 `/api` 失敗時會自動切到離線示範模式（`apps/site/src/app/lib/offline.ts`），頁面上方會顯示「目前是離線示範模式」。資料用 `packages/care` 的種子資料在瀏覽器裡模擬，存在 `localStorage`。改程式碼會即時更新，適合調整畫面；不能註冊或登入自己的帳號。

### 連同 API 與本機資料庫

```sh
pnpm build                                          # 組出 dist/public，Worker 會用它提供網頁
pnpm --filter @wannalive/api run db:migrate:local   # 第一次，或有新的 migration 時
pnpm --filter @wannalive/api dev                    # wrangler dev
```

打開 <http://localhost:8787/app/>。這時網頁和 `/api` 由同一個 Worker 提供，示範登入、註冊與登入都會寫進本機 D1（資料放在 `apps/api/.wrangler/state/`）。

- Worker 提供的是上次 `pnpm build` 的成品。改了網站程式碼要重新 `pnpm build`，才會在 8787 看到。
- `env.AI`（Workers AI）在本機也會連到 Cloudflare，需要先 `npx wrangler login`，而且可能產生費用。沒有登入時，除了 AI 功能，其他功能照常運作。
- 本機不會自動執行排程（每 15 分鐘產生提醒）。要手動觸發一次：`curl "http://localhost:8787/cdn-cgi/local/scheduled"`。

### 文件網站

```sh
pnpm --filter @wannalive/docs dev
```

打開 <http://localhost:4321/docs/>。`docs/` 的原稿會在啟動時同步進 Starlight。

### `pnpm dev`

`pnpm dev` 會用 turbo 同時啟動上面三個開發伺服器：網站在 4321，文件站發現 4321 被占用後改用 4322（<http://localhost:4322/docs/>），API 在 8787。8787 一樣提供上次 `pnpm build` 的成品；4321 的網站仍是離線示範模式，不會連到 8787 的 API。

## 分支與 worktree

- `main` 永遠可以部署。
- 新工作從 `main` 開分支：`feat/<scope>-<topic>`、`fix/<scope>-<topic>`、`docs/<topic>`。
- 多人或多個 AI agent 並行時，每人一個 git worktree：

  ```sh
  git worktree add ../wanna-live-api -b feat/api-auth
  ```

- 一個分支只改自己負責的目錄。共用檔案（`CONTRACT.md`、根目錄 `package.json`、`pnpm-workspace.yaml`、`docs/glossary.json`）由整合者修改；需要變更時在 PR 說明中提出。

## Commit 訊息

採用 [Conventional Commits](https://www.conventionalcommits.org/)，由 commitlint 檢查（`commitlint.config.cjs`）：

```text
<type>(<scope>): <subject>
```

- `type`：`feat`、`fix`、`docs`、`style`、`refactor`、`test`、`chore`、`ci`、`perf`
- `scope`：`site`、`app`、`docs`、`api`、`db`、`ai`、`care`、`finance`、`brand`、`deliverables`、`ci`、`repo`、`aidlc`、`deps`
- `subject` 用英文祈使句，不超過 72 字元，結尾不加句號。

## Pull request

1. 標題沿用 commit 格式。
2. 說明寫清楚改了什麼、為什麼、怎麼驗證（貼上指令與結果）。
3. CI 必須通過：`pnpm typecheck`、`pnpm test`、`pnpm build`。
4. 一律 squash merge，合併後刪除分支。
5. 動到醫療數字時附上資料來源；動到計算邏輯時附上手算案例。

## 文件工具

| 工具 | 位置 | 作用 |
|---|---|---|
| 內容同步 | `apps/docs/scripts/sync-content.mjs` | 建置前把 `docs/user/`、`docs/tech/` 的原稿複製進 Starlight 內容集合 |
| 名詞表 | `docs/glossary.json` | 唯一的名詞來源 |
| 名詞提示 | `apps/docs/src/plugins/remark-glossary.mjs` | 建置時自動在每頁第一次出現的名詞加上說明提示 |
| 排版檢查 | `.claude/settings.json` 的 PostToolUse hook | 編輯 `.md` 後自動執行 `autocorrect --fix` 與 `markdownlint-cli2 --fix`（有安裝才執行） |
| 新增 ADR | `/doc-adr`（`.claude/commands/doc-adr.md`） | 以 MADR 格式建立 `docs/tech/adr/NNNN-title.md` |
| 更新 CHANGELOG | `/doc-changelog`（`.claude/commands/doc-changelog.md`） | 依 Keep a Changelog 格式，從上次發布後的 git log 更新 `CHANGELOG.md` |

寫文件前先讀 `docs/user/AGENTS.md` 或 `docs/tech/AGENTS.md`。

## 不要做的事

- 不提交任何真實個資、病歷影像或金鑰。
- 不用腳本大量開 PR、issue 或留言。
- 不強推（force push）`main`。
