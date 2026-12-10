# 變更紀錄

本專案所有值得注意的變更都記在這裡。格式依循 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.1.0/)，版本號依循 [語意化版本](https://semver.org/lang/zh-TW/)。

## [Unreleased]

## [1.0.0] - 2026-12-11

Demo Day 版本。這一版把 WannaLive 從單一 HTML 的精算示範，重寫為 TypeScript monorepo，部署在單一 Cloudflare Worker 上，網址是 <https://wannalive.yijiun.com>。

### 新增

- App：今天、病程、用藥、營養、檢驗、過敏、照護圈、留言牆、AI 個管師、治療費用與設定，每一頁都有「使用說明」按鈕連到對應文件。（app）
- 一鍵示範登入：病人、家屬、個管師、醫師、照顧服務員、親友六種身分，示範資料每小時重設。（app、api）
- 今天的建議用藥：依兩年的門診處方推算每天該吃的藥，可以同步到用藥清單。（app）
- 照護交接日誌：今天的藥、排便、心情、想吃什麼和醫囑注意事項放在同一頁，給輪班照顧的家人看。（app）
- 資料權限：病人決定每位成員能看哪幾類資料。（app）
- 匯出與匯入：依項目或一次全部匯出成 JSON，在權限範圍內匯入；AI 金鑰不會被匯出。（app）
- 歷史回顧：選一天或一段療程，看當時的用藥、血球、基因檢測與前後事件。（app）
- 註冊後的治療階段引導，以及「接下來可能會發生什麼」卡片。（app）
- 血球圖表標示白血球、血紅素、血小板的正常值範圍；病程頁顯示從移植至今的天數。（app）
- 給醫師的一頁過敏摘要，列印剛好一頁。（app）
- AI 個管師可以選擇或輸入模型，自備金鑰時會載入該金鑰可用的模型；附上取得金鑰的教學。（ai、docs）
- 小盧的健保存摺資料：76 次抽血、10 次基因檢測、7 次住院、兩年的門診處方，以及確診前的就醫紀錄。（care）
- 雙語產品首頁，加上線上動態簡報 `/deck/`。（site）
- Monorepo 骨架：`apps/site`（產品網站與 App）、`apps/docs`（文件網站）、`apps/api`（Cloudflare Worker），以及 `packages/brand`、`packages/care`、`packages/finance`。（repo）
- 跨套件介面契約 `CONTRACT.md`：部署形狀、D1 資料表、API 端點、AI 個管師原則。（repo）
- 「日出」品牌設計 token 與 Logo，支援淺色與深色主題。（brand）
- 小盧（化名）的去識別化病程種子資料，以及各角色的預設可見範圍。（care）
- 文件網站：Astro Starlight，部署於 `/docs`，繁體中文與英文雙語，套用品牌配色、進場動畫（尊重減少動態效果設定）與 Mermaid 圖表。（docs）
- 名詞表 `docs/glossary.json`，以及在建置時自動替文件中的專有名詞加上白話提示框的 remark 外掛。（docs）
- 使用者指南 11 篇與技術文件（架構、API 參考、資料模型、AI 設計與安全、隱私、部署、開發流程、ADR 0001–0004），皆有中英文版。（docs）
- 雙語 README、Claude Code 指令 `/doc-adr`、`/doc-changelog`，以及編輯 Markdown 後自動執行 autocorrect 與 markdownlint 的 hook。（docs）

### 變更

- 舊版 R 精算模型移到 `packages/finance/reference/`，作為新費用模型的驗證答案。（finance）
