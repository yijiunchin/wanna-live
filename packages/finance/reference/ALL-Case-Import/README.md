# Excel 明細匯入 R

## 先用示範檔練習

1. 將 ZIP 解壓到桌面「精算專案 → 精算模型R」，形成 `ALL-Case-Import` 資料夾。
2. 開啟 `ALL-Case-Demo.xlsx`，到「收支明細」把第 4 列的 **C4** 由 18,000 改成 19,000。在「R匯出」確認 **D2 自費醫療**同步變成 19,000，再將 C4 改回 18,000。
3. 包內的 `case_demo.csv` 已從示範表的彙整值產生。要自行匯出時，先切到「R匯出」，用「另存新檔」選「CSV UTF-8（逗號分隔）」，並確認儲存目前工作表。

## 把示範 CSV 餵給原本的 R

在新的 PowerShell 分頁整段貼上以下指令。資料夾名稱沿用你已解壓的 `ALL-R-Split-Payment` 和剛解壓的 `ALL-Case-Import`。

```powershell
$root = Join-Path ([Environment]::GetFolderPath('Desktop')) '精算專案\精算模型R'
$case = Join-Path $root 'ALL-Case-Import'
Set-Location -LiteralPath (Join-Path $root 'ALL-R-Split-Payment')
$env:LC_ALL = 'en-US.UTF-8'
& 'C:\Program Files\R\R-4.6.2\bin\Rscript.exe' --vanilla .\run.R (Join-Path $case 'case_demo.csv') (Join-Path $case 'R-Demo-Results')
```

開啟 `ALL-Case-Import\R-Demo-Results\deterministic_monthly.csv`，可核對三種情境各 12 個月底餘額。這條匯入路徑已在 R 4.6.2 測過，36 筆餘額全數與原 Excel 驗收值一致。

## 日後填自己的個案

用 `ALL-Case-Blank.xlsx`。在「收支明細」左側 A 到 E 欄逐筆填月序、分類、非負金額、資料狀態和依據。月序使用專案原本的確診後第 1 到第 12 月。金額依據可以寫「收據」「已入帳」或「單程估計 × 趟數」。收入用實領金額，家庭減薪已包含在實領收入的差額。支出用家庭實際付出的金額。

資料齊全後，在右側 I 欄將對應月份標為「已核對」。該月未填的分類會彙整為 0。若明細還有「待補」，表格暫停輸出金額，等確認後再匯出。

Excel 的 `insurance_received` 保留已實際入帳的商保金額。本輪示範的 R 指令仍從 `inputs/baseline_settings.csv` 讀取理賠金額及時點來做對照情境。等重建個案時，需另以個案的實際給付資料設定比較條件。個人原始收據留在自己手上，明細用月份和金額即可。
