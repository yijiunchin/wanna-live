---
title: AI 設計與安全
description: AI 個管師的供應商、紅旗症狀預檢、不診斷原則與金鑰處理方式。
sidebar:
  order: 4
---

本頁說明「WannaLive 個管師」的設計原則。端點 `POST /api/ai/chat` 實作在 `apps/api/src/routes/ai.ts`，規則以 `CONTRACT.md` 的「AI 個管師原則」為準。

## 身分與標示

- 名稱是「WannaLive 個管師」，不假裝是真人。
- 每則回覆都標示「AI 產生，不取代醫療判斷」。

## 供應商

| 供應商 | 如何啟用 | 金鑰 |
|---|---|---|
| Cloudflare Workers AI | 預設；不帶任何 header | 不需要，透過 Worker 的 `AI` binding 呼叫 |
| OpenRouter | `X-WL-Provider: openrouter` | `X-WL-Key` |
| Anthropic | `X-WL-Provider: anthropic` | `X-WL-Key` |
| OpenAI | `X-WL-Provider: openai` | `X-WL-Key` |
| Gemini | `X-WL-Provider: gemini` | `X-WL-Key` |

預設走 Workers AI，讓每個人都能免費使用；想用其他模型的人可以自備金鑰（BYOK）。決策脈絡見 [ADR 0002](/docs/tech/adr/0002-free-ai-byok/)。

## 金鑰處理

- `X-WL-Key` 只在該次請求中使用。
- 金鑰不寫入資料庫，也不寫入日誌。
- `ai_messages` 只記錄每則訊息由哪個供應商（`provider`）產生，不記錄金鑰。
- 使用者在個人化設定（`preferences`）裡可以選擇 AI 供應商。

## 紅旗症狀預檢

回覆前，系統先比對 `packages/care/src/seed/xiaolu.json` 的 `redFlags`。遇到列表中的症狀，回覆的**第一句**就請使用者立即就醫或聯絡病房。

| 等級 | 症狀 |
|---|---|
| `er` | 發燒、發冷 |
| `er` | 呼吸急促、喘鳴 |
| `er` | 癲癇 |
| `er` | 血便、血尿、流血不止、大範圍瘀青 |
| `tell-doctor` | 手抖、牙齦發炎 |

`er` 代表需要立即就醫；`tell-doctor` 代表需要告訴醫師。這份清單取自小盧的出院與用藥衛教資料，不是完整的醫療判斷標準。

## 不診斷、不改劑量

- AI 不做診斷。
- AI 不改劑量，也不建議使用者自行調整劑量。
- 劑量與用藥問題請使用者詢問醫師或藥師。

## 兩種模式

| `mode` | 使用者 | 行為 |
|---|---|---|
| `patient` | 病人與照護圈成員 | 回答照護相關問題，遵守上述安全規則 |
| `assist-manager` | 真人個案管理師 | 整理病人近況、列出要追問的事、草擬給病人的建議；**真人確認後才送出** |

```mermaid
flowchart LR
  ai["AI 草擬建議"] --> human{"真人個管師確認"}
  human -->|"同意"| send["送給病人"]
  human -->|"修改或退回"| ai
```

文字版：在 `assist-manager` 模式，AI 只負責草擬；真人個案管理師確認後才送給病人，也可以修改或退回。

## 情感由真人提供

AI 可以提醒家屬聯絡病人，也可以把留言牆（`wall_posts`）的訊息在適當時機送出（`deliver_on`），但不代替家人寫話。
