---
description: 以 MADR 格式新增一份架構決策紀錄（ADR），自動編號
argument-hint: <決策標題，例如「改用 Durable Objects 處理提醒」>
---

# /doc-adr

為下列決策建立一份新的 ADR：

$ARGUMENTS

## 步驟

1. 列出 `docs/tech/adr/` 下符合 `NNNN-*.md` 的檔案，取最大編號加 1，補零成 4 位數（例如 `0005`）。沒有任何 ADR 時從 `0001` 開始。
2. 由標題產生英文 kebab-case slug（全小寫、只用 `a-z0-9-`、最多 6 個字），檔名為 `docs/tech/adr/NNNN-<slug>.md`。
3. 先讀 `docs/tech/AGENTS.md`、`CONTRACT.md` 與相關程式碼。ADR 只能記錄真的做了或正在決定的事，**嚴禁腦補**；不確定的地方寫進「More information」並標示待確認，不要自己編數字。
4. 依下方 MADR 範本撰寫繁體中文版；再於 `docs/tech/en/adr/NNNN-<slug>.md` 寫英文版，內容一致。
5. 在 `docs/tech/adr/index.md` 與 `docs/tech/en/adr/index.md` 的清單加上一列。
6. 若新決策取代舊決策，把舊 ADR 的狀態改為「已被 [NNNN](/docs/tech/adr/NNNN-slug/) 取代」。
7. 執行 `autocorrect --fix` 與 `markdownlint-cli2 --fix` 處理新檔，再跑 `pnpm --filter @wannalive/docs build` 確認可以建置。
8. 回報檔案路徑，建議 commit 訊息：`docs(docs): add ADR NNNN <title>`。

## MADR 範本

格式比照既有的 `docs/tech/adr/0001-typescript-workers-monorepo.md`。

```markdown
---
title: NNNN <決策標題>
description: <一句話說明決策>
sidebar:
  order: <NNNN 的整數，例如 5>
---

- 狀態：提議中 | 已接受 | 已棄用 | 已被 NNNN 取代
- 日期：YYYY-MM-DD

## 脈絡與問題

<兩三句話說明要解決什麼問題，用問句收尾。>

## 決策驅動因素

- <因素 1>
- <因素 2>

## 考慮過的選項

1. <選項 1>
2. <選項 2>
3. <選項 3>

## 決策結果

選擇選項 N：<名稱>，因為 <理由>。

## 後果

好處：

- <…>

壞處：

- <…>

## 更多資訊

<相關連結、後續追蹤、何時重新檢視。>
```

英文版標題用 `Context and problem statement`、`Decision drivers`、`Considered options`、`Decision outcome`、`Consequences`、`More information`，狀態用 Proposed / Accepted / Deprecated / Superseded by NNNN。
