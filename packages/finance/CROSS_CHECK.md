# 交叉驗證紀錄（`@wannalive/finance`）

這份文件列出 TypeScript 函式各自對照了哪一份舊版 R 或 JS 的輸出。測試名稱直接寫出來源檔路徑，執行 `pnpm --filter @wannalive/finance test` 就能重跑全部核對。

預期答案有三種來源：

- **舊版已驗收數字**：v0-actuarial 版本的驗收文件或測試中已寫明的數字，直接當作預期值。
- **R 輸出**：`reference/` 底下 R 模型產生的 `results/*.csv`。`reference/` 內容不修改。
- **手算**：測試註解裡逐步算出的小案例，不依賴任何程式輸出。

另有一項標為「回歸釘選」，是執行舊版 JS 得到的數字，用來確認移植結果逐值一致。這項不算獨立驗證。

## 逐日模型（`src/daily.ts`，測試 `src/daily.test.ts`）

| TS 函式 | 對照來源 | 核對內容 |
|---|---|---|
| `simulateDaily` | 手算 3 例 | 未補款與補款後餘額、日終補款、期初補足（day 0）、同日收支合計、`options` 停用類別、`shock` |
| `simulateDaily` | `git show v0-actuarial:"Final Demo/ALL-Demo-Day-Kit/VERIFICATION.md"` 第 28、36 行；`verification/bilingual.cjs` | 合成案例期初 320,000 元。底線 20,000 元時，第 176 天補 94,400 元（補前 −74,400 元）；底線 0 元時補 74,400 元 |
| `simulateDaily` | 回歸釘選：舊版 `simulate()` 的執行結果 | 同一案例 `K` = 575,550 / 555,550，補款總額 = 255,550 / 235,550 |
| `familyStress` | `verification/daily.test.cjs`（v0-actuarial） | 第 217 天額外支出 0、20,000、30,000、60,000 元，分別在底線 20,000 元與 0 元下核對餘額、補款日與補款額，四組全部重現 |
| `familyStress` | `VERIFICATION.md` 第 36 行 | 第 217 天增加 45,000 元，需補 25,000 元 |
| `estimateCourse`、`courseDaysFromYears` | `verification/daily.test.cjs` | 理賠入帳日改變所需期初現金（15,000 / 20,000 元）；末日入帳納入、期後入帳不認列；1.5 年 = 548 天，2 年 = 730 天 |
| `estimateCourse` | `DEMO-Guide.md` 第 15、16、30 行（v0-actuarial） | 2 年療程需 199,000 元，1.5 年需 151,000 元，第 30 天首補 5,000 元。測試註解附手算：2,000 + 10,000 + 24 × 8,000 − 5,000 = 199,000 |

舊版的合成逐日資料從 `ALL-Demo.html` 的 `const demo` 原樣取出，存成 `src/fixtures/v0-demo-days.json`，共 365 天。

## 月現金流與風險量（`src/monthly.ts`，測試 `src/monthly.test.ts`）

輸入取自 `reference/ALL-R-First-Year/ALL-R-First-Year/inputs/monthly_demo.csv` 與 `demo_weights.csv`。`ALL-Case-Import`、`ALL-R-Split-Payment` 的 `reserve_summary.csv` 與 `ALL-R-First-Year` 的數字相同。

| TS 函式 | R 對應 | 對照來源 | 核對內容 |
|---|---|---|---|
| `monthlyNetFlows`、`monthlyCashflow` | `cashflow_path` | `inputs/excel_benchmark.csv` | 未入帳、第 2 月入帳、第 3 月入帳三案，36 個月底餘額全部相符 |
| `monthlyCashflow` 的 summary | Excel 摘要公式 | `git show v0-actuarial:cashflow-workbook.test.mjs` 的手算 | 最高缺口 71k / 20k / 40k，分別在第 12 / 1 / 2 月；第 12 月月底 −71k / −11k / −11k |
| `monthlyCashflow` | `reserve_through_month` | `results/deterministic_monthly.csv` | `cumulative_net` 抽查；`peak_reserve` 為 81,000 / 30,000 / 50,000 |
| `monthlyCashflow`（12 情境） | `make_paths` | `results/scenario_paths.csv` | 12 個情境的 `required_reserve` 與 `fixed_early_reserve` |
| `reserveQuantile`、`reserveTailMean` | `reserve_quantile`、`reserve_tail_mean` | 手算 1 例；`results/reserve_summary.csv` | fixed_early 46,000 / 46,000 / 81,000；independent 75,000 / 81,000 / 94,400；clustered 75,000 / 85,000 / 116,600（P90 / P95 / ES95） |
| `capitalRisk` | `risk_tables` 的 capital 欄位 | `results/capital_risk.csv` | 期初 50,000 元時，independent 0.185 / 4,905 / 26,513.51，clustered 0.155 / 5,775 / 37,258.06 |

## 個案按月現金流（`src/case.ts`，測試 `src/case.test.ts`）

移植 `reference/ALL-Case-Actual/case_model.R` 的 `case_cashflow`。理賠改用每月實際入帳的 `insurance_received` 欄，只算從第 1 月起連續核對過的月份。

| TS 函式 | R 對應 | 對照來源 | 核對內容 |
|---|---|---|---|
| `caseCashflow` | `case_cashflow` | `ALL-Case-Actual/case-results/case_monthly.csv`、`case_summary.csv` | 只核對第 1 月、期初 10,000 元：第 1 月逐欄數字，第 2–12 月不計算，摘要 10 欄全部相符 |
| `caseCashflow` | `case_cashflow` | `ALL-R-First-Year/.../inputs/excel_benchmark.csv` 第 2 月入帳情境 | 輸入 `ALL-Case-Import/case_demo.csv` 12 個月，12 筆月底餘額相符；所需期初現金 30,000 元同 `deterministic_monthly.csv` 的 `peak_reserve` |
| `caseCashflow` | `case_cashflow` | 手算 2 例 | 第 3 月待補時停在第 2 月；無缺口時首次短缺為空、所需期初現金 0 |
| `caseCashflow` | `validate_whole`、`validate_cashflows` | 同上 R 原始碼 | 第 1 月未核對、月份不是 1–12、金額為負或非整數、期初現金不合法時拒絕 |

## 照護費用估算（`src/index.ts`，測試 `src/index.test.ts`）

`estimateCareCost` 建立在 `simulateDaily` 上，`requiredStartingCash` 直接取用移植後的 `K`。新增的慣例沒有舊版答案可以對照，所以用 7 個手算案例驗證：

1. 只有藥費：每日 10 元、期初 100 元、底線 50 元，需備 80 元。
2. 月淨額在第 30 天入帳；第 29 天前沒有完整月份，不入帳。
3. 藥費、月結餘與一次性支出合併：最低餘額在第 59 天，為 −580 元；需備 1,180 元，最大缺口 680 元，第 11 天首次低於底線。
4. 期初就低於底線：第 0 天即有缺口。
5. 同日收入與藥費按日終合計；需備金額不低於底線。
6. 估算期外的事件不計入；不合法的輸入會拋出錯誤。
7. 恆等式 `maxShortfall = max(0, requiredStartingCash − startingCash)`：以需備金額作為期初現金時，缺口為 0。

### 採用的慣例

- 每日藥費從第 1 天記到第 `days` 天。
- 每月淨額（`monthlyIncome − monthlyLiving`）在每個 30 天月份的月底入帳，也就是第 30、60、90… 天。只計入估算期內完整的月份。這與舊版 `estimateCourse` 一致：固定付款落在期末，估算期之後的金額不提前認列。
- 事件 `amount` 正數為收入、負數為支出，同日收支按日終合計。
- `path` 是不補款時的日終餘額。缺口以 `reserveFloor` 為基準，期初也納入檢查（day 0）。
- 額外輸出 `topUps`、`totalTopUp`，內容是舊版的分次補款計畫：餘額跌破底線當天補回底線。

## 執行環境

套件只用純 TypeScript，沒有使用 Node 內建模組，執行期也沒有任何依賴，可以在 Cloudflare Workers 和瀏覽器中執行。fixture JSON 只有測試會讀取。
