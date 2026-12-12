<p align="center"><b>繁體中文</b> · <a href="README.en.md">English</a></p>

<p align="center">
  <img src="packages/brand/logo.svg" alt="WannaLive" width="320">
</p>

<p align="center">
  小盧（化名）是我們的組員，2026 年 3 月 11 日做了造血幹細胞移植。<br>
  化療期間小盧全身過敏過兩次。因為後來要移植，移植後過敏原會跟著改變，這些過敏沒有記進病歷，只留在他自己畫的紙上。<br>
  WannaLive 想讓下一個家庭不用自己記住每一件事。
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-f26b3a"></a>
  <a href="https://wannalive.yijiun.com"><img alt="網站" src="https://img.shields.io/badge/site-wannalive.yijiun.com-f7b32b"></a>
  <a href="https://wannalive.yijiun.com/docs/"><img alt="文件" src="https://img.shields.io/badge/docs-%2Fdocs-5b7fd6"></a>
</p>

<p align="center">
  <a href="https://wannalive.yijiun.com">產品網站</a> ·
  <a href="https://wannalive.yijiun.com/docs/">文件</a> ·
  <a href="https://wannalive.yijiun.com/docs/user/quick-start/">快速開始</a>
</p>

---

## 定位

WannaLive 是口袋裡的 AI 個案管理師，再加上一個照護圈。病人、家屬、個案管理師、醫師、照顧者和朋友都在同一個圈子裡，各自看到病人允許他們看的資訊。

AI 負責整理、提醒和起草；情感交給真人。AI 可以提醒家人聯絡病人，也能在適當時機送出留言牆上的訊息，但不會代替家人寫話。

## 核心機制

| 機制 | 說明 |
|---|---|
| 照護圈與角色 | 六種角色：`patient`、`family`、`case_manager`、`doctor`、`caregiver`、`friend`。每個角色有預設可見範圍（時間軸、用藥、檢驗、營養、過敏、心情、留言牆、費用），只有病人可以逐項調整。家人用邀請碼加入。 |
| 用藥與提醒 | 記錄藥物、劑量與服藥時間，登記每次服用、漏服或依醫囑略過；忘了吃時，依衛教單規則告訴你能不能補吃。排程每 15 分鐘產生用藥、餐點、回診、留言送達與家人聯絡的提醒，開啟提醒通知後，App 開著時會跳出瀏覽器通知。 |
| 營養規劃 | 依個人偏好、飲食禁忌與目前治療階段，產生一日菜單，並記錄每餐吃了多少。 |
| 症狀與過敏 | 記錄過敏、噁心、發燒、心情等症狀，嚴重度 0–5，可附照片；產生一頁給醫師看的過敏摘要。 |
| AI 個管師 | 名稱是「WannaLive 個管師」，不假裝是真人，每則回覆標示「AI 產生，不取代醫療判斷」。不診斷、不改劑量；遇到紅旗症狀，第一句就請你立即就醫或聯絡病房。另有協助真人個管師的模式，草稿經真人確認才送出。 |
| 免費 AI 與自備金鑰 | 預設使用 Cloudflare Workers AI，不必付費。也可以自備 OpenRouter、Anthropic、OpenAI 或 Gemini 的金鑰；金鑰只在該次請求使用，不寫入資料庫或日誌。 |
| 治療費用估算 | 輸入天數、期初現金、每日藥費、每月收支、一次性事件與想守住的保留餘額，算出期初需備金額、最大缺口與第一次出現缺口的日子。 |
| Demo 模式 | 以示範帳號登入小盧的照護圈。示範資料每小時重設為同一份去識別化種子資料。 |

## 架構摘要

一個 Cloudflare Worker（`wannalive`）服務整個網域 `wannalive.yijiun.com`：

```mermaid
flowchart LR
  U["使用者瀏覽器"] --> W["Cloudflare Worker wannalive"]
  W -->|"/、/en/"| S["產品網站 apps/site"]
  W -->|"/app/"| A["App：React SPA"]
  W -->|"/docs/"| D["文件 apps/docs"]
  W -->|"/api/*"| H["Hono API apps/api"]
  H --> DB[("D1 wannalive-db")]
  H --> R2[("R2 wannalive-uploads")]
  H --> AI["Workers AI 或自備金鑰供應商"]
```

文字版：瀏覽器的請求都進到同一個 Worker。`/`、`/en/`、`/app/`、`/docs/` 由靜態資產提供；`/api/*` 交給 Hono 處理，再讀寫 D1 資料庫、R2 檔案儲存，並呼叫 Workers AI 或使用者自備金鑰的 AI 供應商。

| 路徑 | 內容 |
|---|---|
| `apps/site` | 產品網站與 App（Astro + React） |
| `apps/docs` | 文件網站（Astro Starlight，base `/docs`） |
| `apps/api` | Cloudflare Worker（Hono、D1、R2、Workers AI） |
| `packages/brand` | 「日出」設計 token 與 Logo |
| `packages/care` | 照護領域型別、角色預設可見範圍、小盧的種子資料 |
| `packages/finance` | 治療費用模型；`reference/` 是舊版 R 精算模型，作為驗證答案 |
| `docs/` | 文件原稿（`user/`、`tech/`、`glossary.json`） |

詳見[架構文件](https://wannalive.yijiun.com/docs/tech/architecture/)與[架構決策紀錄](https://wannalive.yijiun.com/docs/tech/adr/)。

## 快速開始

需要 Node.js 與 pnpm（pnpm 版本見根目錄 `package.json` 的 `packageManager` 欄位）。

```sh
pnpm install   # 安裝所有 workspace 的相依套件
pnpm dev       # 以 turbo 同時啟動各 app 的開發伺服器
pnpm build     # 建置全部 app，並用 scripts/assemble.mjs 組成 dist/public
pnpm test      # 執行所有測試
pnpm lint      # 用 Biome 檢查程式碼
pnpm coverage  # 跑全部測試並合併各套件的覆蓋率
pnpm deploy    # 建置後以 wrangler 部署 apps/api 的 Worker（需要 Cloudflare 權限）
```

本機啟動網站：

```sh
pnpm --filter @wannalive/site dev     # http://localhost:4321/app/ ，離線示範模式，不接 API
```

要連同 API 和本機資料庫一起跑（可以註冊、登入），先 `pnpm build`，再執行 `pnpm --filter @wannalive/api run db:migrate:local` 和 `pnpm --filter @wannalive/api dev`，然後打開 <http://localhost:8787/app/>。細節見[開發流程：本機開發](https://wannalive.yijiun.com/docs/tech/development-workflow/#本機開發)。

只想改文件：

```sh
pnpm --filter @wannalive/docs dev     # http://localhost:4321/docs/
pnpm --filter @wannalive/docs build
pnpm --filter @wannalive/docs test    # 名詞表 remark 外掛的單元測試
```

文件原稿在 `docs/`，啟動或建置時會自動同步進 Starlight。推上 `main` 後，GitHub Actions（`.github/workflows/ci.yml`）通過檢查就會套用 D1 migration 並部署到 Cloudflare（流程見[部署文件](https://wannalive.yijiun.com/docs/tech/deployment/)）。

## 資料與模型的限制

- 示範資料只有一位病人：小盧（化名）的 Ph+ ALL 病程。用藥規則、飲食禁忌、紅旗症狀都來自小盧的醫院衛教單，**不能代表其他疾病或其他醫院的指示**。
- 維持用標靶藥每顆 NT$2,009，來自小盧 2026 年 11 月的住院自費醫令清單（21 顆自費 42,189 元，健保部分負擔 0）。這只是一位病人的一張收據，**不代表其他藥物或給付條件**。
- 第一次住院（2025-08-27～10-19，54 天）的收據顯示：健保給付約 68.8 萬點、部分負擔 0，家裡自付 187,913 元，其中 180,000 元是病房費自付差額。另有化療前冷凍保存精子 12,000 元、家人抽血配對 520 元。原件含個資，不放進 repo，種子資料只留日期與金額。
- 健保存摺（2024-12～2026-12）顯示：確診前 4 個月，小盧因為肋骨痛、腰痛在 6 個院所看了 10 次；確診後 7 次住院共申報 2,275,889 點，其中移植那次就占 1,073,208 點，住院部分負擔都是 0。76 次抽血的白血球、血小板與 BCR-ABL1、STR 結果放進 App 的「重生曲線」頁，可以看到從確診白血球 143,460 到最近一次 3,090 的全程。院所名稱與身分證字號不入 repo。
- 費用估算是現金流試算，結果取決於你輸入的數字。舊版 R 模型的機率權重是示範設定，尚無台灣 ALL 家庭資料校準。
- AI 回覆可能出錯。預設的免費模型和自備金鑰的模型，品質都可能不同。

## 隱私

- 種子資料已去識別化：移除姓名、病歷號、生日、醫師姓名、電話與 QR code，當事人同意以化名公開。repo 裡不得出現任何真實個資。
- 每個照護圈成員只看得到病人允許的範圍。
- 登入 session 以 HttpOnly、Secure、SameSite=Lax 的 cookie 保存，資料庫只存隨機 token 的 SHA-256 雜湊。
- 自備的 AI 金鑰只用於當次請求，不寫入資料庫或日誌。祕密只放在 Workers secret 或 GitHub Actions secret。

詳見[隱私與去識別化](https://wannalive.yijiun.com/docs/tech/privacy/)。

## 免責聲明

WannaLive **不是醫療器材**，不提供診斷，也不調整任何藥物劑量；所有醫療決定請依你的醫療團隊指示。費用估算**不是財務建議**。身體出現緊急狀況時，請立即撥打 119 或聯絡病房。完整說明見[免責聲明](https://wannalive.yijiun.com/docs/user/disclaimer/)。

## 參與貢獻

請先讀 [`CONTRIBUTING.md`](CONTRIBUTING.md) 與 [`AGENTS.md`](AGENTS.md)：

- 從 `main` 開短命分支（`feat/<scope>-<topic>`），並行工作各用一個 git worktree。
- Commit 遵循 Conventional Commits，scope 見 `commitlint.config.cjs`。
- PR 一律 squash merge，合併前必須通過 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`。
- 跨套件介面以 `CONTRACT.md` 為準。文件只寫程式碼裡實際存在的東西。

## 授權

[GNU Affero General Public License v3.0](LICENSE)
