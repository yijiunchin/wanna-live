# 建置指令

從專案根目錄執行。需 Node.js 與可解析的 @oai/artifact-tool。若用既有的 Codex 試算表執行環境，程式會尋找其本機依賴。另可設定 CASHFLOW_ARTIFACT_ROOT 指向包含 node_modules 的目錄。遇到檔案鎖定時先關閉活頁簿再重試。

```powershell
node cashflow-workbook.mjs
```

建置會重新開啟匯出的 XLSX，核對摘要公式與結果後才更新交付檔。接著執行 `node --test cashflow-workbook.test.mjs`。

## 依據

- [實作計畫](../code-generation/code-generation-plan.md)記載活頁簿實作步驟與測試範圍。
- [單元測試指令](../code-generation/unit-test-instructions.md)提供正式測試命令。
- [實作摘要](../code-generation/code-summary.md)記載收入計算、缺漏處理與最初的驗證結果。
