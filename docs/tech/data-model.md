---
title: 資料模型
description: D1 資料表、欄位、關聯，以及角色與預設可見範圍。
sidebar:
  order: 3
---

WannaLive 的結構化資料存在 Cloudflare D1（資料庫 `wannalive-db`，binding `DB`）。Drizzle schema 在 `apps/api/src/db/schema.ts`。上傳的檔案（例如症狀照片）存在 R2（`wannalive-uploads`，binding `UPLOADS`），資料表只記錄 `photo_key`。

## 關聯圖

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o| preferences : has
  users ||--o{ circles : "is patient of"
  circles ||--o{ circle_members : has
  users ||--o{ circle_members : joins
  circles ||--o{ invites : issues
  circles ||--o{ timeline_events : has
  circles ||--o{ medications : has
  medications ||--o{ dose_logs : has
  circles ||--o{ labs : has
  circles ||--o{ symptom_logs : has
  circles ||--o{ meals : has
  circles ||--o{ wall_posts : has
  circles ||--o{ reminders : has
  circles ||--o{ ai_messages : has
  users ||--o{ ai_messages : sends
  circles ||--o| finance_plans : has
```

文字版：

- 一位使用者（`users`）可以有多個 `sessions`、一份 `preferences`。
- 一個照護圈（`circles`）屬於一位病人（`patient_user_id`），透過 `circle_members` 連到多位成員。
- 照護圈底下有邀請、時間軸、藥物、檢驗、症狀、餐點、留言、提醒與 AI 訊息，以及最多一份治療費用試算（`finance_plans`）。
- 每筆服藥紀錄（`dose_logs`）屬於一種藥物（`medications`）。

## 資料表

### `users`

| 欄位 | 說明 |
|---|---|
| `id` | text，主鍵 |
| `email` | 唯一 |
| `password_hash` | 密碼雜湊 |
| `display_name` | 顯示名稱 |
| `role` | 角色 |
| `locale` | 語言 |
| `created_at` | 建立時間 |

### `sessions`

| 欄位 | 說明 |
|---|---|
| `id` | text，主鍵；隨機 token 的 SHA-256 |
| `user_id` | 使用者 |
| `expires_at` | 到期時間 |

### `circles`

| 欄位 | 說明 |
|---|---|
| `id` | 照護圈 |
| `patient_user_id` | 病人 |
| `name` | 名稱 |
| `created_at` | 建立時間 |

### `circle_members`

| 欄位 | 說明 |
|---|---|
| `circle_id` | 照護圈 |
| `user_id` | 成員 |
| `role` | 在這個照護圈的角色 |
| `scopes` | 可見範圍，JSON 陣列 |
| `relation` | 和病人的關係，例如「媽媽」 |
| `invited_at` | 邀請時間 |

### `invites`

| 欄位 | 說明 |
|---|---|
| `code` | 主鍵，邀請碼 |
| `circle_id` | 照護圈 |
| `role` | 受邀角色 |
| `created_by` | 建立者 |
| `expires_at` | 到期時間 |

### `preferences`

| 欄位 | 說明 |
|---|---|
| `user_id` | 主鍵 |
| `json` | 個人化設定：飲食喜好、提醒時間、語氣、字級、AI 供應商等 |

### `timeline_events`

| 欄位 | 說明 |
|---|---|
| `id` | 事件 |
| `circle_id` | 照護圈 |
| `date` | 日期 |
| `phase` | 病程階段 |
| `title` | 標題 |
| `detail` | 內容 |
| `created_by` | 建立者 |

種子資料使用的 `phase` 值：`diagnosis`、`induction`、`consolidation`、`event`、`discharge`、`transplant`、`engraftment`、`maintenance`。

### `medications`

| 欄位 | 說明 |
|---|---|
| `id` | 藥物 |
| `circle_id` | 照護圈 |
| `name` | 商品名 |
| `generic` | 學名 |
| `dose` | 劑量 |
| `frequency` | 頻率，例如 `QD`、`Q12H` |
| `times_json` | 服藥時間 |
| `start_date` | 開始日期 |
| `days` | 天數 |
| `notes` | 備註 |

### `dose_logs`

| 欄位 | 說明 |
|---|---|
| `id` | 紀錄 |
| `medication_id` | 藥物 |
| `scheduled_at` | 預定時間 |
| `taken_at` | 實際服用時間 |
| `status` | `taken`、`missed`、`skipped` |

### `labs`

| 欄位 | 說明 |
|---|---|
| `id` | 紀錄 |
| `circle_id` | 照護圈 |
| `date` | 日期 |
| `day_offset` | 相對天數；種子資料以移植日（D0，`transplantDay0`）為基準 |
| `wbc` | 白血球（/µL） |
| `hb` | 血紅素（g/dL） |
| `plt` | 血小板（/µL） |

單位取自種子資料的 `bloodCounts.unit`。

### `symptom_logs`

| 欄位 | 說明 |
|---|---|
| `id` | 紀錄 |
| `circle_id` | 照護圈 |
| `logged_at` | 紀錄時間 |
| `kind` | `allergy`、`nausea`、`fever`、`mood` 等 |
| `severity` | 0–5 |
| `note` | 備註 |
| `photo_key` | R2 物件鍵，可選 |

### `meals`

| 欄位 | 說明 |
|---|---|
| `id` | 紀錄 |
| `circle_id` | 照護圈 |
| `date` | 日期 |
| `slot` | `breakfast`、`lunch`、`dinner`、`snack` |
| `plan` | 計畫菜色 |
| `eaten_pct` | 吃下的比例 |
| `note` | 備註 |

### `wall_posts`

| 欄位 | 說明 |
|---|---|
| `id` | 留言 |
| `circle_id` | 照護圈 |
| `author_user_id` | 作者 |
| `body` | 內容 |
| `kind` | `cheer`、`diary`、`milestone` |
| `deliver_on` | 可選；指定在某日或某事件推送 |
| `created_at` | 建立時間 |

### `reminders`

| 欄位 | 說明 |
|---|---|
| `id` | 提醒 |
| `circle_id` | 照護圈 |
| `target_user_id` | 提醒對象 |
| `kind` | `med`、`meal`、`appointment`、`checkin`、`family-nudge` |
| `due_at` | 到期時間 |
| `payload_json` | 內容 |
| `done_at` | 完成時間 |

Worker 每 15 分鐘執行一次排程（`*/15 * * * *`）：為每個照護圈寫入今天與明天的提醒（id 是決定式的，重跑不會重複），並刪除 30 天前已完成的提醒。詳見[系統架構](/docs/tech/architecture/#排程工作)。

### `ai_messages`

| 欄位 | 說明 |
|---|---|
| `id` | 訊息 |
| `circle_id` | 照護圈 |
| `user_id` | 使用者 |
| `role` | `user`、`assistant` |
| `content` | 內容 |
| `provider` | 產生回覆的 AI 供應商 |
| `created_at` | 建立時間 |

### `finance_plans`

治療費用頁的試算輸入，每個照護圈一份，由 `GET/PUT /api/circles/:id/finance-plan` 讀寫。

| 欄位 | 說明 |
|---|---|
| `circle_id` | 照護圈（主鍵） |
| `json` | 逐日估算、按月記帳、首年準備金與依療程回推的輸入，結構與驗證見 `apps/api/src/lib/finance-plan.ts`。`year`、`course` 為選填，較早的存檔沒有這兩項 |
| `updated_by` | 最後修改的使用者 |
| `updated_at` | 最後修改時間 |

## 角色與預設可見範圍

角色與預設可見範圍定義在 `packages/care/src/index.ts` 的 `DEFAULT_SCOPES`。病人可以逐項調整每位成員的範圍。

| 角色 | `timeline` | `meds` | `labs` | `nutrition` | `allergy` | `mood` | `wall` | `finance` |
|---|---|---|---|---|---|---|---|---|
| `patient` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `family` | ✓ | ✓ | | ✓ | ✓ | ✓ | ✓ | ✓ |
| `case_manager` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
| `doctor` | ✓ | ✓ | ✓ | | ✓ | | | |
| `caregiver` | | ✓ | | ✓ | ✓ | | ✓ | |
| `friend` | | | | | | ✓ | ✓ | |
