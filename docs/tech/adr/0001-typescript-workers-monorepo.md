---
title: 0001 以 TypeScript 在 Cloudflare Workers 上建立 monorepo
description: 為什麼選 TypeScript 與 Cloudflare Workers，而不是 Python 或 Go。
sidebar:
  order: 1
---

- 狀態：已接受
- 日期：2026-12-10

## 脈絡與問題

WannaLive 的前身是單一檔案的 HTML 原型，加上一套用 R 寫的家庭資金短缺精算模型。原型把畫面、資料與計算邏輯塞在同一個檔案裡，難以測試，也難以多人並行修改；它也沒有後端可以存資料或呼叫 AI。

我們要重寫成有網站、App、文件與 API 的產品，而且要讓很小的團隊（加上多個並行的 AI agent）在短時間內完成與維護。要用什麼語言與執行環境？

## 決策驅動因素

- 部署目標是 Cloudflare：D1、R2、Workers AI 都在同一個平台。
- 前端與後端最好用同一種語言，減少切換成本。
- 照護領域型別（角色、可見範圍、種子資料）與費用模型要能在前後端共用。
- 多個 agent 要能在各自的 worktree 平行開發，靠明確的介面契約整合。

## 考慮過的選項

1. TypeScript monorepo，跑在 Cloudflare Workers
2. Python 後端（例如 FastAPI）加 JavaScript 前端
3. Go 後端加 JavaScript 前端

## 決策結果

選擇選項 1：TypeScript monorepo，跑在 Cloudflare Workers。

- Workers 原生執行 JavaScript 與 TypeScript，可以直接使用 D1、R2、Workers AI 的 binding。
- 前端（Astro、React）、後端（Hono）與共用套件（`packages/care`、`packages/finance`）都用 TypeScript，型別一路共用。
- 舊版的問題出在「單一檔案的 HTML」這種結構，不在語言。拆成 `apps/*` 與 `packages/*`，再以 `CONTRACT.md` 定義介面，就能解決可測試性與並行開發的問題。

Python 與 Go 都不是 Workers 的原生語言，需要另外的執行環境；前後端也會變成兩種語言，型別無法共用。

## 後果

好處：

- 一種語言、一套工具（pnpm、Turborepo、Vitest、TypeScript）。
- 前後端共用 `packages/care` 的型別與 `DEFAULT_SCOPES`。
- 整個產品只部署一個 Worker（見 [ADR 0003](/docs/tech/adr/0003-single-worker/)）。

壞處：

- 舊版 R 精算模型要用 TypeScript 重寫。R 模型保留在 `packages/finance/reference/`，作為新實作的驗證答案。
- Workers 執行環境有限制，部分 Node.js 套件需要 `nodejs_compat`，或根本無法使用。

## 更多資訊

- `CONTRACT.md`：跨套件介面契約
- `packages/finance/reference/README.md`：舊版 R 模型說明
