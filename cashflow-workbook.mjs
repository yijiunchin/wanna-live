import { randomUUID } from "node:crypto";
import { rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dependencyRoot = process.env.CASHFLOW_ARTIFACT_ROOT ??
  join(process.env.USERPROFILE ?? ".", ".cache", "codex-runtimes",
    "codex-primary-runtime", "dependencies", "node");
async function loadArtifactTool() {
  try {
    return await import("@oai/artifact-tool");
  } catch (error) {
    if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
  }
  const bundledRequire = createRequire(join(resolve(dependencyRoot), "package.json"));
  return import(pathToFileURL(bundledRequire.resolve("@oai/artifact-tool")).href);
}
const { FileBlob, SpreadsheetFile } = await loadArtifactTool();

const workbookPath = fileURLToPath(new URL(
  "./aidlc/spaces/default/intents/261206-all-family-cashflow/ALL-家庭首年現金流.xlsx",
  import.meta.url,
));
export const sheetName = "首年現金流";
const directIncomeLabel = "直接填實領（選填）";
const numberFormat = "#,##0;(#,##0);0";

export async function openWorkbook(path = workbookPath) {
  return SpreadsheetFile.importXlsx(await FileBlob.load(path));
}

export function updateIncomeFormulas(workbook) {
  const sheet = workbook.worksheets.getItem(sheetName);
  const range = address => sheet.getRange(address);
  const put = (address, value) => { range(address).values = [[value]]; };
  const setFormula = (address, formula) => { range(address).formulas = [[formula]]; };

  if (range("A18").values[0][0] !== directIncomeLabel) {
    // The original table ends at row 25. Move only the affected rows into its spacer.
    for (let row = 25; row >= 18; row--) {
      range(`A${row + 1}:M${row + 1}`).copyFrom(range(`A${row}:M${row}`), "all");
    }
    range("A18:M18").copyFrom(range("A17:M17"), "all");
    range("B18:M18").clear({ applyTo: "contents" });
    range("B18:M18").setNumberFormat(numberFormat);
    put("A18", directIncomeLabel);
  }
  put("A16", "原薪資");
  put("A19", "採用的實領收入");
  put("A40", "可直接填實領收入（包含 0 元）；留空時以原薪資減去請假減薪，兩欄都須填數值。");
  put("A41", "請假減薪只在推算時扣一次，不列入支出。收入待填時，該月起的餘額與缺口暫停顯示。");
  put("A44", "最高缺口若出現多次，顯示最早月次；全年無缺口時顯示「無缺口」。");
  range("A44").format.font = { name: "Microsoft JhengHei", size: 11, color: "#182D43" };

  setFormula("A7", '=IF(ISNUMBER(E11),"第 "&E11&" 月入帳","入帳月待填")');
  setFormula("A8", '=IF(ISNUMBER(H11),"第 "&H11&" 月入帳","入帳月待填")');
  setFormula("A31", "=A7");
  setFormula("A35", "=A8");

  const scenarios = [
    { summary: 6, balance: 29, gap: 30 },
    { summary: 7, balance: 33, gap: 34 },
    { summary: 8, balance: 37, gap: 38 },
  ];
  const months = "BCDEFGHIJKLM";
  for (const [index, col] of Array.from(months).entries()) {
    const previous = months[index - 1];
    // Materialize shared payment formulas so they survive XLSX import and export.
    setFormula(col + 32, `=IF(${col}$14=$E$11,$B$11,0)`);
    setFormula(col + 36, `=IF(${col}$14=$H$11,$B$11,0)`);
    setFormula(col + 19,
      `=IF(ISNUMBER(${col}18),${col}18,IF(COUNT(${col}16:${col}17)=2,${col}16-${col}17,"收入待填"))`);
    setFormula(col + 25, `=SUM(${col}20:${col}24)`);
    setFormula(col + 26, `=IF(ISNUMBER(${col}19),${col}19-${col}25,"")`);
    for (const { balance, gap } of scenarios) {
      const opening = previous ? `${previous}${balance}` : "$K$11";
      setFormula(col + balance,
        `=IF(AND(ISNUMBER(${opening}),ISNUMBER(${col}$26)),${opening}+${col}$26+${col}${balance - 1},"")`);
      setFormula(col + gap, `=IF(ISNUMBER(${col}${balance}),MAX(0,-${col}${balance}),"")`);
    }
  }
  for (const { summary, balance, gap } of scenarios) {
    setFormula("B" + summary, `=IF(COUNT(B${gap}:M${gap})=12,MAX(B${gap}:M${gap}),"待補資料")`);
    setFormula("C" + summary,
      `=IF(ISNUMBER(B${summary}),IF(B${summary}=0,"無缺口",INDEX($B$14:$M$14,1,MATCH(B${summary},B${gap}:M${gap},0))),"待補資料")`);
    setFormula("D" + summary, `=IF(ISNUMBER(M${balance}),M${balance},"待補資料")`);
  }
  workbook.recalculate();
}

async function saveUpdate() {
  const workbook = await openWorkbook();
  updateIncomeFormulas(workbook);
  const previewPath = process.env.CASHFLOW_PREVIEW_PATH;
  if (previewPath) {
    const preview = await workbook.render({ sheetName, range: "A1:M44", scale: 1, format: "png" });
    await writeFile(previewPath, new Uint8Array(await preview.arrayBuffer()));
  }
  const temporaryPath = workbookPath + "." + randomUUID() + ".xlsx";
  try {
    const xlsx = await SpreadsheetFile.exportXlsx(workbook);
    await xlsx.save(temporaryPath);
    // Check the actual serialized file before publishing it in place.
    const reloaded = await openWorkbook(temporaryPath);
    const summary = reloaded.worksheets.getItem(sheetName).getRange("B6:C8");
    if (summary.formulas.flat().some(value => !value) || summary.values.flat().some(value => value == null)) {
      throw new Error("匯出的活頁簿缺少摘要公式或結果。");
    }
    await rename(temporaryPath, workbookPath);
  } finally {
    await rm(temporaryPath, { force: true });
    await rm(temporaryPath + ".inspect.ndjson", { force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await saveUpdate();
}
