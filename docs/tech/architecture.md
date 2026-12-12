---
title: 系統架構
description: 以 arc42 為檢查清單，用 C4 圖說明 WannaLive 的系統脈絡、容器與執行流程。
sidebar:
  order: 1
---

本頁以 [arc42](https://arc42.org/) 為檢查清單整理 WannaLive 的架構。用不到的章節標示「不適用」。介面細節以 `CONTRACT.md` 為準。

## 1. 簡介與目標

WannaLive 是口袋裡的 AI 個案管理師，加上一個讓病人、家人、個案管理師、醫師、照顧者與朋友一起參與的照護圈。示範資料來自組員小盧（化名）的去識別化真實病程。

架構目標：

- 一個人就能部署與維護：單一 Cloudflare Worker、單一網域、單一語言。
- 預設免費可用：AI 預設走 Workers AI，使用者也可以自備金鑰（BYOK）。
- 隱私優先：資料依角色與可見範圍（scopes）過濾，金鑰不落地。
- 雙語：繁體中文（預設）與英文。

## 2. 限制條件

| 類型 | 限制 |
|---|---|
| 執行環境 | Cloudflare Workers（`compatibility_date` `2026-12-01`，`nodejs_compat`） |
| 語言與工具 | TypeScript、pnpm workspace、Turborepo |
| 資料 | D1（SQLite）、R2（上傳檔案）；不得存放真實個資 |
| 網域 | `wannalive.yijiun.com`，由同一個 Worker 提供 |
| 授權 | AGPL-3.0 |
| 規範 | 跨套件介面一律以 `CONTRACT.md` 為準 |

## 3. 系統脈絡與範圍

### C4 System Context

```mermaid
flowchart TB
  patient["病人<br/>patient"]
  circle["照護圈成員<br/>family、caregiver、friend"]
  pro["醫療專業人員<br/>case_manager、doctor"]
  wl["WannaLive<br/>網站、App、文件、API"]
  wai["Cloudflare Workers AI<br/>預設 AI 供應商"]
  byok["外部 AI 供應商<br/>OpenRouter、Anthropic、OpenAI、Gemini<br/>僅在使用者自備金鑰時"]
  patient -->|"記錄用藥、症狀、餐點；和 AI 個管師聊天"| wl
  circle -->|"查看近況、留言打氣"| wl
  pro -->|"查看摘要、assist-manager 模式"| wl
  wl -->|"AI 對話"| wai
  wl -.->|"AI 對話（BYOK）"| byok
```

文字版：

- 使用者：病人（`patient`）、照護圈成員（`family`、`caregiver`、`friend`）、醫療專業人員（`case_manager`、`doctor`）。
- 他們都透過瀏覽器使用 WannaLive 的網站、App 與 API。
- WannaLive 預設呼叫 Cloudflare Workers AI 產生 AI 回覆。
- 使用者自備金鑰時，WannaLive 改呼叫 OpenRouter、Anthropic、OpenAI 或 Gemini 其中之一。

範圍內：照護時間軸、用藥與服藥紀錄、檢驗數值、症狀與過敏紀錄、餐點與營養規劃、留言牆、提醒、AI 個管師、治療費用估算、示範模式。
範圍外：診斷、調整劑量、與醫院資訊系統串接。

## 4. 解決方案策略

| 目標 | 策略 | 相關 ADR |
|---|---|---|
| 一人可維護 | TypeScript monorepo，前後端共用型別 | [ADR 0001](/docs/tech/adr/0001-typescript-workers-monorepo/) |
| 預設免費 | Workers AI 為預設，BYOK 為選項 | [ADR 0002](/docs/tech/adr/0002-free-ai-byok/) |
| 簡單部署 | 一個 Worker 提供網站、App、文件與 API | [ADR 0003](/docs/tech/adr/0003-single-worker/) |
| 真實又安全的示範 | 去識別化真實病程，病人用化名 | [ADR 0004](/docs/tech/adr/0004-deidentified-pseudonym-data/) |

## 5. 建構區塊視圖

### C4 Container

```mermaid
flowchart TB
  user["使用者的瀏覽器"]
  subgraph worker["Cloudflare Worker：wannalive"]
    assets["Static assets<br/>dist/public"]
    api["API<br/>Hono，/api/*"]
    cron["排程觸發<br/>每 15 分鐘"]
  end
  site["產品網站<br/>apps/site，Astro<br/>/ 與 /en/"]
  app["App<br/>apps/site 內的 React SPA<br/>/app/"]
  docs["文件網站<br/>apps/docs，Starlight<br/>/docs/"]
  d1[("D1<br/>wannalive-db")]
  r2[("R2<br/>wannalive-uploads")]
  ai["Workers AI"]
  user --> assets
  user -->|"JSON、SSE"| api
  assets --- site
  assets --- app
  assets --- docs
  api -->|"binding DB"| d1
  api -->|"binding UPLOADS"| r2
  api -->|"binding AI"| ai
  cron --> d1
```

文字版：

| 容器 | 技術 | 職責 |
|---|---|---|
| 產品網站 | `apps/site`，Astro | 提供 `/` 與 `/en/` |
| App | `apps/site` 內的 React SPA，HashRouter | 提供 `/app/`，例如 `/app/#/timeline` |
| 文件網站 | `apps/docs`，Astro Starlight | 提供 `/docs/` |
| API | `apps/api`，Hono | 處理 `/api/*` |
| 排程觸發 | Worker cron `*/15 * * * *`，`scheduled` handler 呼叫 `runCron` | 產生今天與明天的 `reminders`，清理過期資料 |
| D1 | `wannalive-db`，binding `DB` | 結構化資料 |
| R2 | `wannalive-uploads`，binding `UPLOADS` | 上傳檔案，例如症狀照片 |
| Workers AI | binding `AI` | 預設 AI 供應商 |

共用套件：

- `packages/brand`：設計 token（`tokens.css`）與 Logo。
- `packages/care`：角色、可見範圍（`DEFAULT_SCOPES`）與小盧的去識別化種子資料。
- `packages/finance`：治療費用模型（`estimateCareCost`）；`reference/` 是舊版 R 模型，作為驗證答案。

## 6. 執行期視圖

### AI 個管師對話

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant W as Worker API
  participant D as D1
  participant P as AI 供應商
  B->>W: POST /api/ai/chat，cookie wl_session
  W->>D: 驗證 session，讀取 circle 與 scopes
  W->>W: 檢查是否出現 redFlags 症狀
  alt 有 X-WL-Provider 與 X-WL-Key
    W->>P: 以使用者金鑰呼叫外部供應商
  else 沒有
    W->>P: 呼叫 Workers AI
  end
  P-->>W: 串流回覆
  W-->>B: SSE 串流
  W->>D: 寫入 ai_messages，含 provider（示範帳號不寫入）
```

文字版：

1. 瀏覽器帶著 `wl_session` cookie 呼叫 `POST /api/ai/chat`。
2. Worker 驗證 session，確認呼叫者在該照護圈的角色與可見範圍。
3. Worker 先比對種子資料的 `redFlags`；命中時，Worker 先串流一段就醫提醒，請使用者立即就醫或聯絡病房，再接上 AI 回覆。
4. 有 `X-WL-Provider` 與 `X-WL-Key` 時改用外部供應商，否則用 Workers AI。金鑰只用於這次請求。
5. 回覆以 SSE 串流回瀏覽器，訊息寫入 `ai_messages`，並記錄 `provider`。示範帳號是所有訪客共用的，對話不寫入資料庫。

詳見 [AI 設計與安全](/docs/tech/ai-safety/)。

### 示範模式登入

`POST /api/demo/login` 帶入角色，以示範帳號登入小盧的照護圈。示範資料可以寫入；登入時如果距離上次重設已超過一小時，Worker 會把示範圈子重設為同一份種子，並刪掉示範圈子在 R2 的照片。

### 排程工作

`apps/api/src/index.ts` 的 `scheduled` handler 每 15 分鐘呼叫 `apps/api/src/cron.ts` 的 `runCron`：

1. 對每個照護圈呼叫 `materializeReminders`，寫入今天與明天的提醒（用藥、餐點、回診前一晚、家人聯絡、排定送出的留言）。提醒 id 是決定式的，重跑不會重複。
2. 刪除過期的 `sessions`。
3. 刪除一天前的 `login_attempts`（登入失敗與限流紀錄）。
4. 刪除 30 天前已完成的 `reminders`。

使用者用 `GET /api/me/reminders` 讀取自己的提醒，用 `POST /api/me/reminders/:id/done` 標記完成。

## 7. 部署視圖

單一 Worker `wannalive` 綁定自訂網域 `wannalive.yijiun.com`。`run_worker_first: ["/api/*"]` 讓 API 請求先進 Worker，其餘路徑直接由 static assets 回應。詳見 [部署與 CI/CD](/docs/tech/deployment/)。

## 8. 橫切概念

- **多語系**：`zh-TW`（預設）與 `en`，偏好存在 `localStorage['wl-lang']`。文件網站以繁體中文為根目錄、英文在 `/docs/en/`。
- **主題**：`<html data-theme="light|dark">`，偏好存在 `localStorage['wl-theme']`；未設定時跟隨系統。色彩與字型只用 `packages/brand/tokens.css` 的 `--wl-*` 變數。
- **動畫**：一律尊重 `prefers-reduced-motion`。
- **驗證**：cookie `wl_session`（HttpOnly、Secure、SameSite=Lax）；資料庫只存 token 的 SHA-256。
- **授權**：照護圈成員依角色取得預設可見範圍，只有病人可以調整。API 依呼叫者的 scopes 過濾資料。
- **錯誤格式**：`{ "error": { "code": "string", "message": "string" } }`。

## 9. 架構決策

見 [架構決策紀錄](/docs/tech/adr/)。

## 10. 品質需求

| 品質 | 做法 |
|---|---|
| 安全性 | 不診斷、不改劑量；紅旗症狀優先就醫 |
| 隱私 | 去識別化、可見範圍、金鑰不落地 |
| 可及性 | 雙語、深淺色主題、尊重減少動態效果設定 |
| 可維護性 | 單一語言、共用型別、CI 檢查 lint、typecheck、test、覆蓋率與 build |

## 11. 風險與技術債

- AI 回覆可能出錯：以紅旗預檢、固定標示「AI 產生，不取代醫療判斷」與真人確認（`assist-manager` 模式）降低風險。
- 示範資料只有一位病人的病程，不代表其他病人。
- 治療費用估算是模型結果，不是財務建議。
- 提醒通知靠 App 開著時每分鐘輪詢 `GET /api/me/reminders` 再用瀏覽器的 Notification API 顯示，沒有 Web Push；關掉分頁就收不到。

## 12. 名詞表

見 `docs/glossary.json`。文件網站會在每頁第一次出現名詞時自動加上說明提示。
