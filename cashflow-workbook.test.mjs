import assert from "node:assert/strict";
import { test } from "node:test";
import { openWorkbook, sheetName } from "./cashflow-workbook.mjs";

async function fixture() {
  const workbook = await openWorkbook();
  const sheet = workbook.worksheets.getItem(sheetName);
  return {
    read: address => sheet.getRange(address).values,
    formula: address => sheet.getRange(address).formulas[0][0],
    write(address, value) {
      const cell = sheet.getRange(address);
      if (value === null) cell.clear({ applyTo: "contents" });
      else cell.values = [[value]];
    },
    recalculate: () => workbook.recalculate(),
  };
}

const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const baselineCases = [
  { name: "無商保給付", row: 29, summary: 6, payoutMonth: 0, peak: 71, first: 12,
    balances: [-20, -40, -50, -53, -56, -59, -61, -63, -65, -67, -69, -71] },
  { name: "60,000 元第 2 月入帳", row: 33, summary: 7, payoutMonth: 2, peak: 20, first: 1,
    balances: [-20, 20, 10, 7, 4, 1, -1, -3, -5, -7, -9, -11] },
  { name: "60,000 元第 3 月入帳", row: 37, summary: 8, payoutMonth: 3, peak: 40, first: 2,
    balances: [-20, -40, 10, 7, 4, 1, -1, -3, -5, -7, -9, -11] },
];

test("12 個月及來源和示範假設標示", async () => {
  const { read, formula } = await fixture();
  assert.deepEqual(read("B14:M14")[0], months);
  assert.match(read("A3")[0][0], /新台幣元.*示範假設/);
  assert.match(read("A42")[0][0], /治療階段分類.*兒童癌症診療指引/);
  assert.match(read("A43")[0][0], /^https:\/\//);
  for (const address of ["C19", "C29", "C30", "B6", "C6"]) {
    assert.match(formula(address), /^=/);
  }
});

for (const { name, row, summary, payoutMonth, peak, first, balances } of baselineCases) {
  test(`手算核對 ${name}`, async () => {
    const { read } = await fixture();
    assert.deepEqual(read(`B${row - 1}:M${row - 1}`)[0],
      months.map(month => month === payoutMonth ? 60000 : 0));
    assert.deepEqual(read(`B${row}:M${row}`)[0], balances.map(value => value * 1000));
    assert.deepEqual(read(`B${row + 1}:M${row + 1}`)[0],
      balances.map(value => Math.max(0, -value * 1000)));
    assert.deepEqual(read(`B${summary}:C${summary}`)[0], [peak * 1000, first]);
  });
}

test("兩種薪資輸入均只反映一次減薪", async () => {
  const { read, write, recalculate } = await fixture();
  assert.deepEqual(read("C16:C19"), [[60000], [4000], [null], [56000]]);
  assert.deepEqual(read("C25:C26"), [[76000], [-20000]]);
  write("C18", 56000);
  recalculate();
  assert.deepEqual(read("C25:C26"), [[76000], [-20000]]);
});

test("第 2 月留空只暫停受影響結果，補值後恢復", async () => {
  const { read, write, recalculate } = await fixture();
  write("C16", null);
  write("C17", null);
  recalculate();
  assert.equal(read("C19")[0][0], "收入待填");
  assert.equal(read("D19")[0][0], 57000);
  for (const { row, summary } of baselineCases) {
    assert.deepEqual(read(`B${row}:M${row}`)[0], [-20000, ...Array(11).fill("")]);
    assert.deepEqual(read(`B${row + 1}:M${row + 1}`)[0], [20000, ...Array(11).fill("")]);
    assert.deepEqual(read(`B${summary}:C${summary}`)[0], ["待補資料", "待補資料"]);
  }
  write("C18", 56000);
  recalculate();
  assert.equal(read("C29")[0][0], -40000);
  assert.deepEqual(read("B6:C6")[0], [71000, 12]);
});

test("第 2 月只有直接收入 0 元，後續月份照算", async () => {
  const { read, write, recalculate } = await fixture();
  write("C16", null);
  write("C17", null);
  write("C18", 0);
  recalculate();
  assert.equal(read("C19")[0][0], 0);
  assert.deepEqual(read("B29:M29")[0],
    [-20, -96, -106, -109, -112, -115, -117, -119, -121, -123, -125, -127].map(value => value * 1000));
  assert.deepEqual(read("B6:C6")[0], [127000, 12]);
});

test("直接輸入 0 元優先於原薪資與減薪推算", async () => {
  const { read, write, recalculate } = await fixture();
  write("C18", 0);
  recalculate();
  assert.deepEqual(read("C16:C19"), [[60000], [4000], [0], [0]]);
  assert.equal(read("C29")[0][0], -96000);
  assert.deepEqual(read("B6:C6")[0], [127000, 12]);
});

test("薪資推算可使用數值 0 的減薪欄", async () => {
  const { read, write, recalculate } = await fixture();
  write("C17", 0);
  recalculate();
  assert.equal(read("C19")[0][0], 60000);
  assert.equal(read("C29")[0][0], -36000);
});

test("兩個理賠情境的標題隨各自入帳月份更新並可還原", async () => {
  const { read, write, recalculate } = await fixture();
  assert.deepEqual(read("A7:C7")[0], ["第 2 月入帳", 20000, 1]);
  assert.equal(read("A31")[0][0], "第 2 月入帳");
  write("E11", 3);
  recalculate();
  assert.deepEqual(read("A7:C7")[0], ["第 3 月入帳", 40000, 2]);
  assert.equal(read("A31")[0][0], "第 3 月入帳");
  write("H11", 2);
  recalculate();
  assert.deepEqual(read("A8:C8")[0], ["第 2 月入帳", 20000, 1]);
  assert.equal(read("A35")[0][0], "第 2 月入帳");
  write("E11", 2);
  write("H11", 3);
  recalculate();
  assert.deepEqual(read("A7:C8"), [
    ["第 2 月入帳", 20000, 1],
    ["第 3 月入帳", 40000, 2],
  ]);
  assert.equal(read("A31")[0][0], "第 2 月入帳");
  assert.equal(read("A35")[0][0], "第 3 月入帳");
});

test("最高缺口相同時採最早月份，全年無缺口時標明", async () => {
  const { read, write, recalculate } = await fixture();
  write("C18", 76000);
  write("D18", 150000);
  recalculate();
  assert.equal(read("B29")[0][0], read("C29")[0][0]);
  assert.deepEqual(read("B6:C6")[0], [20000, 1]);
  write("K11", 200000);
  recalculate();
  assert.deepEqual(read("B6:C8"), Array(3).fill([0, "無缺口"]));
});
