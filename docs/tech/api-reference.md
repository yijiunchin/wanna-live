---
title: API 參考
description: WannaLive /api 端點、驗證、錯誤格式與 AI 串流的規格。
sidebar:
  order: 2
---

本頁整理 `CONTRACT.md` 定義的 API，路由實作在 `apps/api/src/routes/`。行為以 `CONTRACT.md` 為準。

## 共通規則

- 所有端點都在 `/api` 底下，請求與回應都是 JSON（AI 對話例外，回傳 SSE 串流）。
- 登入後，伺服器設定 cookie `wl_session`，屬性為 `HttpOnly`、`Secure`、`SameSite=Lax`。資料庫只存隨機 token 的 SHA-256。
- 與照護圈有關的資料，依呼叫者在該圈的 `scopes` 過濾。
- 錯誤回應格式：

  ```json
  { "error": { "code": "string", "message": "string" } }
  ```

- 操作太頻繁回 `429`（`rate_limited`），請求內容太大回 `413`（`too_large`）。上限見 [隱私與去識別化](/docs/tech/privacy/#用量限制)。

## 健康檢查

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET` | `/api/health` | 回傳 `{ "ok": true, "service": "wannalive-api" }` |

## 驗證

| 方法 | 路徑 | 請求 | 回應 |
|---|---|---|---|
| `POST` | `/api/auth/register` | `{email, password, displayName, role, locale}` | `{user}` |
| `POST` | `/api/auth/login` | `{email, password}` | `{user}` |
| `POST` | `/api/auth/logout` | — | — |
| `GET` | `/api/auth/me` | — | `{user, circles: [{id, name, role, scopes}]}` |
| `POST` | `/api/demo/login` | `{role}` | 以示範帳號登入小盧的照護圈 |
| `POST` | `/api/demo/reset` | — | 示範照護圈超過一分鐘沒重設時，重設成種子資料；回應 `{ok, circleId}` |

`role` 可用值：`patient`、`family`、`case_manager`、`doctor`、`caregiver`、`friend`。

示範模式的資料可以寫入。示範登入時，如果距離上次重設已超過一小時，就重設成同一份種子（`packages/care/src/seed/xiaolu.json`）。

## 照護圈總覽

| 方法 | 路徑 | 回應 |
|---|---|---|
| `GET` | `/api/circles/:id/overview` | `{patient, today: {meds, meals, appointments}, latestLabs, moodTrend, wallHighlights, nudges}` |

回應內容依呼叫者的 `scopes` 過濾。

## 時間軸、用藥與時間表

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET`、`POST` | `/api/circles/:id/timeline` | 讀取或新增病程事件 |
| `GET`、`POST` | `/api/circles/:id/medications` | 讀取或新增藥物 |
| `POST` | `/api/medications/:id/doses` | 記錄服藥，請求 `{scheduledAt, status}` |
| `GET` | `/api/circles/:id/schedule?date=YYYY-MM-DD` | 當日用藥、餐點、回診的時間表 |
| `GET`、`POST` | `/api/circles/:id/appointments` | 讀取或新增回診，請求 `{date, time, dept, note, fasting}`；新增時為病人、家屬與照護員建立回診提醒。需要 `timeline` 範圍 |

`status` 可用值：`taken`、`missed`、`skipped`。

## 檢驗、症狀與過敏

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET`、`POST` | `/api/circles/:id/labs` | 讀取或新增檢驗數值（白血球、血紅素、血小板） |
| `GET`、`POST` | `/api/circles/:id/symptoms` | 讀取或新增症狀紀錄 |
| `GET` | `/api/circles/:id/allergy-summary` | 給醫師看的一頁過敏摘要 |
| `POST` | `/api/circles/:id/uploads` | 上傳一張症狀照片（JPEG、PNG、WebP，最大 5 MB）到 R2，回應 `{photoKey}`；每人每小時最多 30 張。需要 `allergy` 範圍 |
| `GET` | `/api/circles/:id/uploads/:file` | 讀取上傳的照片。需要 `allergy` 範圍 |

## 飲食

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET`、`POST` | `/api/circles/:id/meals` | 讀取或新增餐點紀錄 |
| `GET` | `/api/circles/:id/nutrition-plan?date=` | 依偏好、禁忌與當前階段產生的一日菜單 |

## 留言牆

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET`、`POST` | `/api/circles/:id/wall` | 讀取或新增留言 |

## 成員與邀請

| 方法 | 路徑 | 請求 | 回應 |
|---|---|---|---|
| `GET`、`POST` | `/api/circles/:id/members` | — | — |
| `POST` | `/api/circles/:id/invites` | — | `{code}` |
| `POST` | `/api/invites/:code/accept` | — | — |
| `PATCH` | `/api/circles/:id/members/:userId` | `{scopes}` | — |

只有病人可以修改成員的 `scopes`。病人以外的成員邀請或加入的人，範圍不會超過邀請人自己的，見 [隱私與去識別化](/docs/tech/privacy/#誰能看到什麼)。

## 個人化設定

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET`、`PUT` | `/api/me/preferences` | 讀取或更新個人化設定，例如飲食喜好、提醒時間、語氣、字級、AI 供應商 |
| `GET` | `/api/me/reminders?within=&all=` | 指派給自己、已到期（或 `within` 分鐘內將到期）且未完成的提醒；`all=1` 列出全部 |
| `POST` | `/api/me/reminders/:id/done` | 把自己的一則提醒標成完成 |

## AI 對話

`POST /api/ai/chat`

請求：

```json
{
  "circleId": "string",
  "messages": [{ "role": "user", "content": "string" }],
  "mode": "patient"
}
```

- `mode`：`patient` 或 `assist-manager`。
- 回應：SSE（Server-Sent Events）串流。

選擇供應商的 header：

| Header | 說明 |
|---|---|
| `X-WL-Provider` | `openrouter`、`anthropic`、`openai`、`gemini`；省略時使用 Workers AI |
| `X-WL-Key` | 使用者自備金鑰。只在該次請求使用，不寫入資料庫或日誌 |

安全規則見 [AI 設計與安全](/docs/tech/ai-safety/)。

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET` | `/api/ai/history?circleId=` | 自己在該照護圈最近 50 則對話；示範帳號回傳空陣列 |
| `GET` | `/api/ai/models?provider=` | 列出供應商可用的模型，外部供應商需帶 `X-WL-Key`；每人每 10 分鐘最多 30 次 |

## 治療費用估算

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET` | `/api/finance/estimate?…` | 治療費用估算，由 `packages/finance` 計算 |
| `GET` | `/api/circles/:id/finance-plan` | 讀取照護圈存的試算輸入：`{plan, updatedAt, updatedBy}`，還沒存過時 `plan` 為 `null`。需要 `finance` 範圍 |
| `PUT` | `/api/circles/:id/finance-plan` | `{plan}` 覆蓋整份試算輸入（逐日估算、按月記帳、首年準備金、依療程回推），伺服器逐欄驗證。需要 `finance` 範圍 |

`CONTRACT.md` 尚未定義查詢參數的細節。`packages/finance` 的公開介面是 `estimateCareCost(input: CareCostInput): CareCostResult`：

| `CareCostInput` 欄位 | 說明 |
|---|---|
| `days` | 估算天數 |
| `startingCash` | 期初現金（元） |
| `dailyDrugCost` | 每日固定藥費（元），例如維持用標靶藥 |
| `monthlyIncome` | 每月家庭收入（元） |
| `monthlyLiving` | 每月生活支出（元） |
| `events` | 一次性事件：`{day, amount, label}`，正為收入、負為支出 |
| `reserveFloor` | 想守住的最低餘額（元） |

| `CareCostResult` 欄位 | 說明 |
|---|---|
| `requiredStartingCash` | 為了全程不低於 `reserveFloor`，期初需要的現金 |
| `maxShortfall` | 最大缺口 |
| `firstShortfallDay` | 第一次出現缺口的日子，沒有則為 `null` |
| `path` | 每日餘額 `{day, balance}` |

### 按月記帳（前端計算，沒有 API）

治療費用頁的「按月記帳」不呼叫 API。前端直接用 `packages/finance` 的 `caseCashflow(months, initialCash)` 計算。它移植自舊版 R 模型 `reference/ALL-Case-Actual/case_model.R` 的 `case_cashflow`，對照紀錄見 `packages/finance/CROSS_CHECK.md`。

| 參數 | 說明 |
|---|---|
| `months` | 第 1–12 月的 `CaseMonth`：`netIncome`、`insuranceReceived`、`living`、`medical`、`copay`、`transport`、`paidCare`（非負整數），以及 `status`：`actual`、`estimate`、`demo`、`unverified`、`pending` |
| `initialCash` | 第 1 月開始時的現金（非負整數） |

只計算從第 1 月起連續為 `actual`、`estimate` 或 `demo` 的月份。回傳每月的 `balance`、`gap`、`reserveThroughMonth`（未計算的月份為 `null`），以及 `summary` 的 `requiredInitialCash`、`peakGap`、`firstShortfallMonth`、`lastMonthBalance` 等欄位。示範數字是 `CASE_DEMO_MONTHS`，取自 `reference/ALL-Case-Import/case_demo.csv`。

### 首年準備金與依療程回推（前端計算，沒有 API）

這兩種方式也不呼叫 API，計算都在 `packages/finance`，移植自舊版 `ALL-Demo.html`。

| 函式 | 說明 |
|---|---|
| `simulateDaily(days, u, L, options)` | 365 天逐日模擬。`u` 是期初資金，`L` 是保留餘額（只求付清時為 0），`options` 可關閉 `pair`、`collection`、`train`、`hotel`、`family` 類別。回傳 `K`（期初需備）、`plan`（每次補款的 `d`、`amount`、`before`、`after`）、`paid` 與每日 `path` |
| `withExtraExpense(days, amount, day)` | 在第 `day` 天加一筆 `extra` 類別的支出 |
| `scenarioRisk(days, u, L, options, scenarios, alpha)` | 在第 217 天加入各情境的額外支出，回傳有權重的情境數、低於門檻的情境數、加權機率與目標準備金。權重合計不是 100、金額為負或 `alpha` 不在 [0, 100) 時丟出錯誤 |
| `familyStress(extra, floor)` | 家長示範案例 |
| `redactDays(days)` | 每天依類別合計，累計金額取到百元，供下載展示資料 |
| `estimateCourse(duration, cash, reserve, interval, fee, events)` | 依療程回推期初需備；`courseDaysFromYears(years)` 把年數換成天數 |

預設資料是 `FIRST_YEAR_DEMO_DAYS`（合成家庭，`packages/finance/src/fixtures/v0-demo-days.json`）。讀取原 Excel 活頁簿、另存私人副本與匯出 CSV 都在瀏覽器裡完成（`apps/site/src/app/features/finance/lib/workbook.ts`），檔案不會送到伺服器。
