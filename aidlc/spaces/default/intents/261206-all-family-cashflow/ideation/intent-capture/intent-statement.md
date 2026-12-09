# 研究目標與範圍

## 研究問題

台灣急性淋巴性白血病（ALL）學生患者家庭在確診後首年，哪個月底最缺現金、缺多少？同筆商保理賠晚一個月入帳，最高月底缺口會如何變化？ [desc] [Q1] [Q8]

## 使用者與用途

以一個虛構的台灣 ALL 學生患者家庭示範。Excel 原型供專案作者與政大風保精算組面試委員閱讀，作為面試展示。 [Q2] [Q4] [Q5]

## 驗收指標

三種情境均能手算核對確診後 12 個月的每月餘額、最高月底資金缺口及首次出現該缺口的月份。 [Q3] [Q8]

## 第一版範圍

- 分析單一家庭確診後 12 個月。依誘導、鞏固／強化、維持等階段整理自費醫療、交通與照護費用，並納入家庭生活支出、實領收入及商保實收入帳。若由原薪資推算實領收入，請假減薪只扣一次。若已輸入減薪後的實領收入，就直接採用。請假減薪不另列為支出或再次扣除。 [desc] [Q1] [Q8]
- 比較無商保給付、60,000 元於第 2 月入帳，以及同樣 60,000 元於第 3 月入帳。後兩案只改入帳月份。 [Q8]
- 案例金額與療程月份標為示範假設，台灣參考資料另行註明。 [desc] [Q8]

## Initial Scope Signal

- 方案（workflow-selected）為 `poc`。 [scope]

## Sources

- [desc] Initial description: "我想做一個政大風保精算組面試專案，研究台灣急性淋巴性白血病（ALL）患者確診後第一年的家庭資金缺口。第一版以學生家庭為示範，依誘導、鞏固／強化、維持等治療階段整理費用，逐月計算自費醫療、交通、照護、家人請假造成的收入變化，以及保險給付入帳。請先提出 Excel 欄位、三個可以手算驗證的情境，以及可查的台灣資料來源。標明哪些數字有資料支持、哪些是示範假設，等我確認再寫程式。"
- [scope] Workflow-selected scope: `poc`.
- [Q1] `intent-capture-questions.md#q1`
- [Q2] `intent-capture-questions.md#q2`
- [Q3] `intent-capture-questions.md#q3`
- [Q4] `intent-capture-questions.md#q4`
- [Q5] `intent-capture-questions.md#q5`
- [Q6] `intent-capture-questions.md#q6`
- [Q7] `intent-capture-questions.md#q7`
- [Q8] `intent-capture-questions.md#q8`

## Assumptions & Open Questions

None.
