# 貢獻指南

## 分支

- `main` 永遠可以部署。推上 `main` 就會觸發 GitHub Actions，自動部署到 `wannalive.yijiun.com`。
- 新工作從 `main` 開分支：`feat/<scope>-<topic>`、`fix/<scope>-<topic>`、`docs/<topic>`。
- 多人或多個 AI agent 並行時，每人一個 git worktree：

  ```sh
  git worktree add ../wanna-live-api -b feat/api-auth
  ```

- 一個分支只改自己負責的目錄。需要改共用檔案（`CONTRACT.md`、根目錄 `package.json`、`pnpm-workspace.yaml`、`docs/glossary.json`）時，在 PR 說明中提出，由整合者處理。

## Commit 訊息

採用 [Conventional Commits](https://www.conventionalcommits.org/)：

```text
<type>(<scope>): <subject>
```

- `type`：`feat`、`fix`、`docs`、`style`、`refactor`、`test`、`chore`、`ci`、`perf`
- `scope`：`site`、`app`、`docs`、`api`、`db`、`ai`、`care`、`finance`、`brand`、`deliverables`、`ci`、`repo`、`aidlc`、`deps`
- `subject` 用英文祈使句，不超過 72 字元，結尾不加句號。

## Pull Request

1. 標題沿用 commit 格式。
2. 說明要寫：改了什麼、為什麼、怎麼驗證（貼上指令與結果）。
3. CI 必須通過：`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`，而且全專案行覆蓋率不能低於 85%（`pnpm coverage --min 85`）。

本地的 git hooks 由 lefthook 管理，`pnpm install` 會自動安裝：

- commit 前：用 Biome 檢查暫存的檔案，並跑 `pnpm typecheck`。
- 寫 commit 訊息時：用 commitlint 檢查格式。
- push 前：跑 `pnpm test`。

真的需要暫時跳過時，在指令前加 `LEFTHOOK=0`。
4. 一律 squash merge，合併後刪除分支。
5. 動到醫療數字時，附上資料來源；動到計算邏輯時，附上手算案例。

## 不要做的事

- 不提交任何真實個資、病歷影像或金鑰。
- 不用腳本大量開 PR、issue 或留言。
- 不強推（force push）`main`。
