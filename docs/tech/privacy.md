---
title: 隱私與去識別化
description: 示範資料如何去識別化、誰能看到什麼，以及 session 與金鑰的處理方式。
sidebar:
  order: 5
---

## 去識別化規則

示範資料 `packages/care/src/seed/xiaolu.json` 是組員小盧（化名）的真實病程，已經去識別化。repo 的任何地方都**不得**出現：

- 真實姓名（病人一律稱「小盧」，英文 `Lu`）
- 病歷號
- 身分證號
- 生日
- 醫師姓名
- 電話
- QR code

種子資料的 `_meta` 記錄了資料的來源與同意：

| 欄位 | 內容 |
|---|---|
| `description` | 數值取自組員本人提供的病歷掃描，已移除姓名、病歷號、生日、醫師姓名、電話、QR code；日期保留以呈現真實病程 |
| `source` | 出院叮囑單、處方、化療同意書、移植血球紀錄表、藥物衛教單、病人自繪過敏時序圖（原件不入 repo） |
| `consent` | 當事人同意以化名公開去識別化資料 |

醫療數字必須能追溯到種子資料的 `source` 或其他文件來源；查不到就不寫。例如，維持用標靶藥的每日藥費 NT$2,009 在種子資料中附有來源：2026 年 11 月住院自費醫令清單。收據原件含姓名與住院帳號，不放進 repo。

決策脈絡見 [ADR 0004](/docs/tech/adr/0004-deidentified-pseudonym-data/)。

## 誰能看到什麼

照護圈的每位成員都有 `scopes`（可見範圍）。成員加入時依角色取得 `DEFAULT_SCOPES` 的預設值，之後只有病人可以透過 `PATCH /api/circles/:id/members/:userId` 調整。API 依呼叫者的 `scopes` 過濾回應。預設值見 [資料模型](/docs/tech/data-model/#角色與預設可見範圍)。

可用的範圍：`timeline`、`meds`、`labs`、`nutrition`、`allergy`、`mood`、`wall`、`finance`。

病人以外的成員（例如家屬或個管師）發邀請碼或用 Email 加人時，新成員拿到的範圍是「角色預設值」和「邀請人目前的範圍」的交集。家屬某一項被病人收回後，就不能靠邀請另一個帳號再拿回來。範圍在接受邀請的當下計算；如果邀請人已經不在照護圈裡，邀請碼就失效。

## Session

- 登入後，伺服器設定 cookie `wl_session`，屬性為 `HttpOnly`、`Secure`、`SameSite=Lax`。
- `sessions.id` 存的是隨機 token 的 SHA-256，不存 token 原文。

## 上傳檔案

症狀照片等上傳檔案存在 R2（`wannalive-uploads`），`symptom_logs` 只記錄物件鍵 `photo_key`。只接受 JPEG、PNG、WebP，單張最大 5 MB。

## 示範帳號

示範帳號由所有訪客共用，所以：

- 和 AI 個管師的對話不存檔，`GET /api/ai/history` 一律回空清單。
- 示範資料重設時，一併刪掉示範圈子在 R2 的照片。

## 用量限制

超過上限時，API 回 `429`，錯誤碼 `rate_limited`（登入失敗次數過多是 `too_many_attempts`）。計數存在 D1 的 `login_attempts` 表，cron 每天清掉一天前的紀錄。

| 動作 | 上限 | 計數對象 |
|---|---|---|
| `POST /api/auth/register` | 每小時 10 次 | IP |
| `POST /api/auth/login` | 15 分鐘 30 次；同一帳號 15 分鐘內失敗 5 次 | IP；Email |
| `POST /api/demo/login` | 每小時 60 次 | IP |
| `POST /api/ai/chat` | 10 分鐘 20 則 | 帳號（示範帳號以 IP 計） |
| `GET /api/ai/models` | 10 分鐘 30 次 | 帳號（示範帳號以 IP 計） |
| `POST /api/circles/:id/uploads` | 每小時 30 張 | 帳號（示範帳號以 IP 計） |
| `POST /api/circles/:id/members` | 每小時 20 次 | 帳號（示範帳號以 IP 計） |
| `POST /api/invites/:code/accept` | 每小時猜錯 10 次 | 帳號（示範帳號以 IP 計） |

IP 取自 Cloudflare 的 `CF-Connecting-IP`。本機開發沒有這個標頭，以 IP 計的限制會略過。

## 請求大小

照片上傳最大 5 MB，其他請求的內容最大 256 KB。超過時回 `413`，錯誤碼 `too_large`。

## 安全標頭

- `/api/*`：由 Worker 加上 `Content-Security-Policy: default-src 'none'`、`X-Frame-Options: DENY`、`X-Content-Type-Options: nosniff`、`Strict-Transport-Security` 與 `Cache-Control: no-store`。
- 網站、App、文件與簡報：由 `apps/site/public/_headers` 設定。CSP 的 `connect-src 'self'` 讓頁面只能連回自己的 `/api`，就算頁面被注入程式碼，也送不出存在瀏覽器裡的 AI 金鑰。`frame-ancestors 'none'` 與 `X-Frame-Options: DENY` 防止頁面被嵌進其他網站。

## 祕密與金鑰

- API key、token 只放在 Workers secret 或 GitHub Actions secret，不進 repo。
- 使用者自備的 AI 金鑰（`X-WL-Key`）只在該次請求使用，不寫入資料庫或日誌。詳見 [AI 設計與安全](/docs/tech/ai-safety/)。
