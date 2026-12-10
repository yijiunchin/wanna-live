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

## Session

- 登入後，伺服器設定 cookie `wl_session`，屬性為 `HttpOnly`、`Secure`、`SameSite=Lax`。
- `sessions.id` 存的是隨機 token 的 SHA-256，不存 token 原文。

## 上傳檔案

症狀照片等上傳檔案存在 R2（`wannalive-uploads`），`symptom_logs` 只記錄物件鍵 `photo_key`。

## 祕密與金鑰

- API key、token 只放在 Workers secret 或 GitHub Actions secret，不進 repo。
- 使用者自備的 AI 金鑰（`X-WL-Key`）只在該次請求使用，不寫入資料庫或日誌。詳見 [AI 設計與安全](/docs/tech/ai-safety/)。
