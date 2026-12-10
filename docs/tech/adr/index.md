---
title: 架構決策紀錄
description: WannaLive 的架構決策紀錄（ADR），採 MADR 格式。
sidebar:
  order: 0
---

架構決策紀錄（ADR）記下重要的技術選擇：當時的問題、考慮過的選項、最後的決定與後果。格式採 [MADR](https://adr.github.io/madr/)。

| 編號 | 決策 | 狀態 |
|---|---|---|
| [0001](/docs/tech/adr/0001-typescript-workers-monorepo/) | 以 TypeScript 在 Cloudflare Workers 上建立 monorepo | 已接受 |
| [0002](/docs/tech/adr/0002-free-ai-byok/) | AI 預設免費，並支援自備金鑰（BYOK） | 已接受 |
| [0003](/docs/tech/adr/0003-single-worker/) | 用單一 Worker 提供網站、App、文件與 API | 已接受 |
| [0004](/docs/tech/adr/0004-deidentified-pseudonym-data/) | 示範使用化名的去識別化真實資料 | 已接受 |

## 新增 ADR

在 Claude Code 執行 `/doc-adr <標題>`（定義在 `.claude/commands/doc-adr.md`）。指令會在 `docs/tech/adr/` 取下一個編號，以 MADR 範本建立 `NNNN-title.md`。建立後：

1. 補上英文版 `docs/tech/en/adr/NNNN-title.md`。
2. 更新本頁與英文版的清單。
3. 已接受的 ADR 不改內容；決策改變時新增一份 ADR，並把舊的狀態改成「被 NNNN 取代」。
