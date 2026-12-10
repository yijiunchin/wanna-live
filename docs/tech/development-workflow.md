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
| `packages/care` | 照護領域型別與阿辰（化名）去識別化種子資料 |
| `packages/finance` | 照護費用模型；`reference/` 是舊版 R 模型，作為驗證答案 |
| `docs/` | Markdown 原稿（`user/`、`tech/`、`glossary.json`） |

跨套件介面一律以 `CONTRACT.md` 為準。

## 常用指令

| 指令 | 作用 |
|---|---|
| `pnpm install` | 安裝依賴 |
| `pnpm dev` | `turbo run dev`，啟動各 app 的開發伺服器 |
| `pnpm build` | `turbo run build`，再執行 `scripts/assemble.mjs` 組出 `dist/public` |
| `pnpm test` | `turbo run test` |
| `pnpm typecheck` | `turbo run typecheck` |
| `pnpm lint` | `turbo run lint` |
| `pnpm deploy` | 建置後由 `apps/api` 部署 Worker |
| `pnpm --filter @wannalive/docs build` | 只建置文件網站 |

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
