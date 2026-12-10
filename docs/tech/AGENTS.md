# 技術文件寫作規範（docs/tech）

本目錄是 WannaLive 技術文件的原稿。讀者是開發者、評審與未來的維護者。動手前先讀根目錄 `AGENTS.md` 的「WannaLive 專案規則」與 `CONTRACT.md`。

## 唯一事實來源

- 只寫 `CONTRACT.md`、程式碼與設定檔裡實際存在的東西：API、欄位、參數、指令、檔案路徑。
- 規格已寫進 `CONTRACT.md`、但實作還在進行的功能，要標示「依 CONTRACT.md 規格」（英文版寫 "per CONTRACT.md"）。
- 查不到來源的數字、模型名稱、速率限制、效能指標一律不寫。醫療數字必須能追溯到 `packages/care/src/seed/xiaolu.json`。
- `CONTRACT.md` 改了，對應的 API、資料模型與架構文件要一起更新。

## 風格：Google developer documentation style

- 用第二人稱（「你」／"you"）、現在式、主動語態。
- 標題用 sentence case（英文只有首字與專有名詞大寫）；中文標題簡短、不加句號。
- 程式碼識別字、檔名、指令、HTTP 路徑、header、環境變數一律用 code font，例如 `POST /api/auth/login`、`X-WL-Provider`。
- 先講結論，再講細節。一段只講一件事；步驟用編號清單，並列事項用項目清單，欄位對照用表格。
- 不寫行銷語氣，不用「強大」「無縫」「革命性」這類字。

## 架構文件：arc42 只當檢查清單

- `architecture.md` 依 arc42 的 12 節逐一檢查；用不到的章節保留標題並寫「不適用」與一句原因，或直接省略。不要為了填滿章節而寫內容。
- 架構圖採 C4 模型：至少有 System Context 與 Container 兩張圖。
- 圖一律用 Mermaid（```mermaid 區塊），網站會在瀏覽器端繪製。C4 圖用 `flowchart` 表達，節點文字加雙引號。
- 每張圖後面緊接「文字版」（英文版 "Text version"），用清單或表格寫出同樣的資訊，讓無法顯示圖的讀者與螢幕閱讀器也看得懂。

## 架構決策紀錄（ADR）

- ADR 放在 `docs/tech/adr/NNNN-<slug>.md`，英文版放 `docs/tech/en/adr/NNNN-<slug>.md`，格式採 MADR。
- 用 `/doc-adr` 指令（`.claude/commands/doc-adr.md`）建立新 ADR，它會自動取下一個編號。
- 已接受的 ADR 不改內容；決策改變時新增一份 ADR，並把舊的狀態改成「被 NNNN 取代」。
- 新增 ADR 後，更新 `docs/tech/adr/index.md` 與英文版的清單。

## 檔案與 frontmatter

- 中文原稿：`docs/tech/<slug>.md`；英文：`docs/tech/en/<slug>.md`。兩邊檔名相同，內容同步更新。
- 只用純 Markdown（`.md`），不用 MDX。
- frontmatter 必填：

  ```yaml
  ---
  title: 標題
  description: 一句話說明
  sidebar:
    order: 1
  ---
  ```

- 站內連結用絕對路徑：中文 `/docs/tech/<slug>/`，英文 `/docs/en/tech/<slug>/`；使用者文件在 `/docs/user/<slug>/`。
- 建置時 `apps/docs/scripts/sync-content.mjs` 會把本目錄複製進 Starlight 的內容集合；不要直接改 `apps/docs/src/content/docs/` 底下的同步產物。

## 中文排版

- 使用臺灣慣用語（例如「資料庫」「伺服器」「預設」「設定」）。
- 遵循《中文文案排版指北》：中英文、中文與數字之間加半形空白；使用全形標點；專有名詞大小寫正確（`Cloudflare Workers`、`TypeScript`、`GitHub`）。
- 存檔時 `.claude/settings.json` 的 hook 會自動跑 `autocorrect --fix` 與 `markdownlint-cli2 --fix`。

## 名詞

- 非工程背景讀者難懂的詞（例如 D1、R2、SSE、BYOK）要收錄在 `docs/glossary.json`。網站會自動在每頁第一次出現時加上說明提示，作者不用手動標記。
