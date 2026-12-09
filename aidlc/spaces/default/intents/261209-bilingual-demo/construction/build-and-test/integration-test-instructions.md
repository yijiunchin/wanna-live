# 離線整合驗收

從專案根目錄執行：

```powershell
node --test 'Final Demo/ALL-Demo-Day-Kit/verification/demo.test.cjs' 'Final Demo/ALL-Demo-Day-Kit/verification/daily.test.cjs'
node --test 'demo/family-reserve/model.test.mjs' 'cashflow-workbook.test.mjs'
```

完整解壓展示包後，在包內執行 `node verification/bilingual.cjs`，環境需有 Edge 與 Playwright。模組若位於非預設位置，設定 `PLAYWRIGHT_MODULE` 為其模組路徑。以 InPrivate 開啟 ChatGPT 網址另驗訪客存取。
