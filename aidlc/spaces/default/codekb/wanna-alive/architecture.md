## Architecture Analysis

### System Overview
瀏覽器從單一 HTML 載入展示。輸入、試算、畫圖及活頁簿解析都在本機執行。

### Architectural Style
單頁應用以 DOM 事件調用內嵌 JavaScript；一組數值模型供多個介面使用。

### Component Relationships
```mermaid
flowchart LR
    Inputs --> Model
    Workbook --> Model
    Model --> Results
    Results --> Evidence
```

表單或活頁簿提供事件，模型產生餘額及補款計畫，畫面可再開啟交易依據。

### Data Flow
週期費用及個別收支依日分組。simulate 回傳補款、每日餘額與期初需要的總額。

### Key Design Decisions
單檔交付可離線展示。畫面含中文常數，表格格式也使用固定中文名稱。

### Improvement Opportunities
將系統產生的文字與活頁簿來源識別分開處理。切換語言時維持頁籤、輸入及選定日期。

## Interaction Diagrams
```sequenceDiagram
    participant P as Parent
    participant V as View
    participant M as Model
    P->>V: Change available cash
    V->>M: Simulate both balance targets
    M-->>V: Return paths and top-ups
    P->>V: Open transaction details
```

家長調整金額後，畫面以兩種餘額門檻試算，使用者可點選交易依據。
