---
description: 依 Keep a Changelog，用上次發布以來的 git log 更新 CHANGELOG.md
argument-hint: "[版本號，例如 0.2.0；省略則只更新 Unreleased]"
---

# /doc-changelog

依 [Keep a Changelog 1.1.0](https://keepachangelog.com/zh-TW/1.1.0/) 更新根目錄的 `CHANGELOG.md`。參數：`$ARGUMENTS`

## 步驟

1. 找出上次發布：`git describe --tags --abbrev=0`。沒有 tag 時，以 `CHANGELOG.md` 最新一個已發布版本的日期為界；都沒有就從第一個 commit 開始。
2. 讀取變更：`git log <上次發布>..HEAD --no-merges --pretty=format:'%h %s'`。
3. 依 Conventional Commits 的 type 分類：
   - `feat` → **新增（Added）**
   - `fix` → **修正（Fixed）**
   - `perf`、`refactor`、行為改變的 `chore` → **變更（Changed）**
   - 移除功能 → **移除（Removed）**；標記棄用 → **棄用（Deprecated）**
   - 與安全、隱私、金鑰處理相關 → **安全（Security）**
   - `docs`、`style`、`test`、`ci`、`build`、純 `chore`：只在對使用者有意義時才寫
4. 每一條用使用者看得懂的一句話描述結果，不要照抄 commit subject；括號內附 scope，例如「（api）」。只寫 commit 實際做了的事，**嚴禁腦補**。
5. 合併到 `## [Unreleased]` 底下，保留既有條目、去除重複。
6. 若給了版本號：把 Unreleased 的內容移到 `## [版本號] - YYYY-MM-DD`（用今天的日期），留下空的 Unreleased，並更新檔尾的比較連結。
7. 中文條目用臺灣慣用語，最後執行 `autocorrect --fix CHANGELOG.md`。
8. 回報新增了哪些條目，建議 commit 訊息：`docs(repo): update changelog`。不要自行建立 tag 或推送。
