# 跨套件介面契約（並行開發用）

所有 sub agent 以本檔為準。要改契約，由主 agent 統一修改，其他 agent 不得自行改動。

## 部署形狀

- 單一 Cloudflare Worker `wannalive`（`apps/api`），自訂網域 `wannalive.yijiun.com`。
- Worker 以 static assets 提供 `dist/public/`：
  - `/`、`/en/`：產品網站（`apps/site`，Astro）
  - `/app/`：登入後的 App（`apps/site` 內的 React SPA，HashRouter，例如 `/app/#/timeline`）
  - `/docs/`：文件網站（`apps/docs`，Starlight，base `/docs`）
- `/api/*` 由 Hono 處理（`run_worker_first: ["/api/*"]`）。
- `scripts/assemble.mjs` 把 `apps/site/dist` 複製到 `dist/public`，把 `apps/docs/dist` 複製到 `dist/public/docs`。
- Cloudflare 資源（帳號 `yijiun`，id `05f3506fbce39765993cba10adb9a70b`）：
  - D1 `wannalive-db`，id `e9e48e10-375e-4996-aa0c-0b654560eda4`，binding `DB`
  - R2 `wannalive-uploads`，binding `UPLOADS`
  - Workers AI，binding `AI`

## 品牌

- 色彩與字型只能用 `packages/brand/tokens.css` 的 CSS 變數（`--wl-*`），不要寫死色碼。
- 主題切換：`<html data-theme="light|dark">`，存在 `localStorage['wl-theme']`；未設定時跟隨系統。
- 語言：`zh-TW`（預設）與 `en`，存在 `localStorage['wl-lang']`。
- Logo：`packages/brand/logo.svg`、`logo-mark.svg`。
- 動畫：一律尊重 `prefers-reduced-motion`。

## 角色（Role）

`patient`、`family`、`case_manager`、`doctor`、`caregiver`、`friend`。型別與預設可見範圍在 `packages/care/src/index.ts`（`DEFAULT_SCOPES`）。

## 資料庫（D1，Drizzle schema 在 `apps/api/src/db/schema.ts`）

| 表 | 欄位 |
|---|---|
| `users` | `id` text pk, `email` unique, `password_hash`, `display_name`, `role`, `locale`, `created_at` |
| `sessions` | `id` text pk（隨機 token 的 SHA-256）, `user_id`, `expires_at` |
| `circles` | `id`, `patient_user_id`, `name`, `created_at` |
| `circle_members` | `circle_id`, `user_id`, `role`, `scopes`（JSON 陣列）, `relation`（例如「媽媽」）, `invited_at` |
| `invites` | `code` pk, `circle_id`, `role`, `created_by`, `expires_at` |
| `preferences` | `user_id` pk, `json`（個人化設定：飲食喜好、提醒時間、語氣、字級、AI 供應商等） |
| `timeline_events` | `id`, `circle_id`, `date`, `phase`, `title`, `detail`, `created_by` |
| `medications` | `id`, `circle_id`, `name`, `generic`, `dose`, `frequency`, `times_json`, `start_date`, `days`, `notes` |
| `dose_logs` | `id`, `medication_id`, `scheduled_at`, `taken_at`, `status`（taken/missed/skipped） |
| `labs` | `id`, `circle_id`, `date`, `day_offset`, `wbc`, `hb`, `plt` |
| `symptom_logs` | `id`, `circle_id`, `logged_at`, `kind`（allergy/nausea/fever/mood/…）, `severity` 0–5, `note`, `photo_key` |
| `meals` | `id`, `circle_id`, `date`, `slot`（breakfast/lunch/dinner/snack）, `plan`, `eaten_pct`, `note` |
| `wall_posts` | `id`, `circle_id`, `author_user_id`, `body`, `kind`（cheer/diary/milestone）, `deliver_on`（可選：指定在某日或某事件推送）, `created_at` |
| `reminders` | `id`, `circle_id`, `target_user_id`, `kind`（med/meal/appointment/checkin/family-nudge）, `due_at`, `payload_json`, `done_at` |
| `ai_messages` | `id`, `circle_id`, `user_id`, `role`（user/assistant）, `content`, `provider`, `created_at` |

## API（全部 JSON，前綴 `/api`，cookie `wl_session`，HttpOnly、Secure、SameSite=Lax）

錯誤格式：`{ "error": { "code": "string", "message": "string" } }`。

- `POST /api/auth/register` `{email,password,displayName,role,locale}` → `{user}`
- `POST /api/auth/login` `{email,password}` → `{user}`
- `POST /api/auth/logout`
- `GET  /api/auth/me` → `{user, circles:[{id,name,role,scopes}]}`
- `POST /api/demo/login` `{role}` → 以示範帳號登入小盧的照護圈（示範資料唯讀重設：每次登入都是同一份種子）
- `GET  /api/circles/:id/overview` → 今日摘要：`{patient, today:{meds,meals,appointments}, latestLabs, moodTrend, wallHighlights, nudges}`（依呼叫者 scopes 過濾）
- `GET/POST /api/circles/:id/timeline`
- `GET/POST /api/circles/:id/medications`；`POST /api/medications/:id/doses` `{scheduledAt,status}`
- `GET  /api/circles/:id/schedule?date=YYYY-MM-DD` → 當日用藥、餐點、回診的時間表
- `GET/POST /api/circles/:id/labs`
- `GET/POST /api/circles/:id/symptoms`
- `GET  /api/circles/:id/allergy-summary` → 給醫師看的一頁過敏摘要
- `GET/POST /api/circles/:id/meals`；`GET /api/circles/:id/nutrition-plan?date=` → 依偏好、禁忌與當前階段產生的一日菜單
- `GET/POST /api/circles/:id/wall`
- `GET/POST /api/circles/:id/members`；`POST /api/circles/:id/invites` → `{code}`；`POST /api/invites/:code/accept`
- `PATCH /api/circles/:id/members/:userId` `{scopes}`（只有病人可改）
- `GET/PUT /api/me/preferences`
- `POST /api/ai/chat` `{circleId, messages:[{role,content}], mode:'patient'|'assist-manager'}` → SSE 串流
  - 供應商由 header 決定：預設 Workers AI；`X-WL-Provider: openrouter|anthropic|openai|gemini` 加 `X-WL-Key: <使用者自備金鑰>`。金鑰只在該次請求使用，不寫入資料庫或日誌。
- `GET  /api/finance/estimate?…` → 照護費用估算（`packages/finance`）

## AI 個管師原則

- 名稱是「WannaLive 個管師」，不假裝是真人，每則回覆標示「AI 產生，不取代醫療判斷」。
- 不診斷、不改劑量。遇到 `redFlags`（`packages/care` 種子）裡的症狀，第一句就請使用者立即就醫或聯絡病房。
- `assist-manager` 模式：替真人個管師整理病人近況、列出要追問的事、草擬給病人的建議，由真人確認後才送出。
- 情感由真人提供：AI 可以提醒家屬聯絡病人、把留言牆的訊息在適當時機送出，但不代替家人寫話。

## 種子資料

`packages/care/src/seed/xiaolu.json`：小盧（化名）的去識別化真實病程。示範模式全部用這份資料；任何地方都不得出現真實姓名、病歷號、醫師姓名。

## 後端實作後補充（2026-12-10）

- 新增表 `login_attempts`：登入失敗 5 次鎖 15 分鐘。
- `GET/POST /api/circles/:id/appointments`：回診存於 `reminders`（`kind=appointment`）。
- `GET/POST /api/circles/:id/uploads`：症狀照片上傳到 R2。
- `GET /api/ai/history`；`GET /api/me/reminders`；`POST /api/me/reminders/:id/done`。
- 偏好設定欄位定義見 `apps/api/src/lib/preferences.ts`。
- `/api/ai/chat` SSE 事件：`meta`、`delta`、`done`。預設模型 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`，可用 `WL_AI_MODEL` 覆寫；`X-WL-Model` 可指定外部供應商模型。
- 寫入請求必須是 JSON 且 Origin 同源（CSRF 防護）。
- 示範資料可寫入，每小時自動重設；示範留言標註「（示範留言）」；示範用藥開始日設為當天。

## 治療費用試算存檔（2026-12-12）

- 新增表 `finance_plans`：`circle_id` pk, `json`, `updated_by`, `updated_at`。每個照護圈一份治療費用頁的試算輸入（逐日估算與按月記帳）。
- `GET/PUT /api/circles/:id/finance-plan`：需要 `finance` 範圍。GET → `{plan, updatedAt, updatedBy}`，還沒存過時 `plan` 為 `null`；PUT `{plan}` 覆蓋整份。`plan.mode` 為 `daily`、`monthly`、`year` 或 `course`；`year`（首年準備金）與 `course`（依療程回推）為選填。欄位與驗證見 `apps/api/src/lib/finance-plan.ts`。
- 示範模式的前端不讀也不存；示範資料重設時一併清除示範圈子的 `finance_plans`。
- 按月記帳的計算在前端以 `packages/finance` 的 `caseCashflow` 進行，不經過 API。
