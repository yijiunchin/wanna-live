---
title: API 參考
description: WannaLive /api 端點、驗證、錯誤格式與 AI 串流的規格。
sidebar:
  order: 2
---

本頁整理 `CONTRACT.md` 定義的 API。除了 `GET /api/health`，下列端點都**依 CONTRACT.md 規格**實作中；行為以 `CONTRACT.md` 為準。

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
| `GET` | `/api/health` | 回傳 `{ "ok": true }`（已實作） |

## 驗證

| 方法 | 路徑 | 請求 | 回應 |
|---|---|---|---|
| `POST` | `/api/auth/register` | `{email, password, displayName, role, locale}` | `{user}` |
| `POST` | `/api/auth/login` | `{email, password}` | `{user}` |
| `POST` | `/api/auth/logout` | — | — |
| `GET` | `/api/auth/me` | — | `{user, circles: [{id, name, role, scopes}]}` |
| `POST` | `/api/demo/login` | `{role}` | 以示範帳號登入小盧的照護圈 |

`role` 可用值：`patient`、`family`、`case_manager`、`doctor`、`caregiver`、`friend`。

示範模式的資料每次登入都重設成同一份種子（`packages/care/src/seed/xiaolu.json`）。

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

`status` 可用值：`taken`、`missed`、`skipped`。

## 檢驗、症狀與過敏

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET`、`POST` | `/api/circles/:id/labs` | 讀取或新增檢驗數值（白血球、血紅素、血小板） |
| `GET`、`POST` | `/api/circles/:id/symptoms` | 讀取或新增症狀紀錄 |
| `GET` | `/api/circles/:id/allergy-summary` | 給醫師看的一頁過敏摘要 |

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

## 治療費用估算

| 方法 | 路徑 | 說明 |
|---|---|---|
| `GET` | `/api/finance/estimate?…` | 治療費用估算，由 `packages/finance` 計算 |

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
