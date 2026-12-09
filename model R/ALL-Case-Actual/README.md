# 個案現金流與實際理賠

這個版本使用「R匯出」CSV 的 `insurance_received` 欄位，在收到理賠的月份把該筆金額加入現金流。已核對並連續的月份可以先算。只核對到第 1 月時，結果只顯示第 1 月。若第 2 月尚未核對，即使第 3 月已有金額，也要等第 2 月的餘額補齊才會接著算。

## 先試跑第 1 月

將 ZIP 解壓到桌面「精算專案 → 精算模型R」，成為 `ALL-Case-Actual` 資料夾。開新 PowerShell 分頁並貼上

```powershell
$root = Join-Path ([Environment]::GetFolderPath('Desktop')) '精算專案\精算模型R'
Set-Location -LiteralPath (Join-Path $root 'ALL-Case-Actual')
$env:LC_ALL = 'en-US.UTF-8'
& 'C:\Program Files\R\R-4.6.2\bin\Rscript.exe' --vanilla .\run_case.R .\case_demo_first_month.csv 10000
```

打開 `case-results/case_monthly.csv`。這例只有第 1 月核對完成，期初現金 10,000 元，第 1 月底餘額為 −20,000 元，額外缺口為 20,000 元。第 2–12 月保留狀態，金額留白。

## 改用自己的 Excel

核對過「收支明細」的月份後，切到「R匯出」，另存為 **CSV UTF-8（逗號分隔）**。把 `case-input.csv` 放在 `ALL-Case-Actual` 裡。將指令最後一行的檔名換成 `.\case-input.csv`，將 `10000` 換成個案第 1 月開始時可用的現金金額。保留 `.xlsx` 作為主表。

若首月顯示「未核對」或「待補」，先回 Excel 把當月核對完成再匯出。月份核對後，沒有理賠入帳的月份填 0。已知是估計的收支在明細中保留估計標籤。

| 結果檔案 | 內容 |
|---|---|
| `case_monthly.csv` | 每月實領收入、支出、已入帳理賠、月底餘額和缺口 |
| `case_summary.csv` | 可計算月數、首次短缺月、觀察期間最高缺口和所需期初現金 |

個案表重建這條收支時序。先前的 P95 分析則沿用獨立的示範情境權重。
