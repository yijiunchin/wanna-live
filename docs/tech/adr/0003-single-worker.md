---
title: 0003 用單一 Worker 提供網站、App、文件與 API
description: 一個 Cloudflare Worker 同時提供產品網站、App、文件網站與 API。
sidebar:
  order: 3
---

- 狀態：已接受
- 日期：2026-12-10

## 脈絡與問題

WannaLive 有四個對外的部分：產品網站、登入後的 App、文件網站與 API。它們可以各自部署在不同服務與子網域，也可以合在一起。要怎麼部署？

## 決策驅動因素

- 一個人就能部署與維護。
- 登入 cookie 要能在 App 與 API 之間直接使用，不想處理跨網域 cookie 與 CORS。
- 一次部署就讓所有部分保持相同版本。

## 考慮過的選項

1. 單一 Worker：static assets 提供網站、App 與文件，Hono 處理 `/api/*`
2. 分開部署：網站與文件用 Cloudflare Pages，API 用獨立的 Worker，各用一個子網域
3. 網站與 API 分開，文件放在第三方文件平台

## 決策結果

選擇選項 1。

- Worker `wannalive` 綁定 `wannalive.yijiun.com`。
- `scripts/assemble.mjs` 把 `apps/site/dist` 與 `apps/docs/dist` 組成 `dist/public`，作為 static assets。
- `run_worker_first: ["/api/*"]` 讓 API 請求先進 Worker，其他路徑直接回應靜態檔案。

## 後果

好處：

- 同一個網域，`wl_session` cookie 可以用 `SameSite=Lax`，不需要 CORS。
- `pnpm deploy` 一次部署全部。
- 只有一組 binding 與一份 `wrangler.jsonc`。

壞處：

- 任何一個 app 建置失敗，整體都無法部署。
- 文件網站必須設定 base `/docs`，站內連結都要帶這個前綴。

## 更多資訊

- [部署與 CI/CD](/docs/tech/deployment/)
