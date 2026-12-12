// @vitest-environment happy-dom
// 舊版私人活頁簿的讀寫。測試只用虛構的資料列，工作表名稱是匯入格式的一部分。
import { describe, expect, it } from 'vitest';
import { addDashboards, daysToCsv, readBook, unzip, zipStore } from './workbook';

const enc = new TextEncoder();
const dec = new TextDecoder();
const NAMES = ['逐日現金流－學保', '支出明細', '回診交通住宿', '住院高鐵', '家人陪病高鐵'];
const num = (col: string, row: number, n: number) => `<c r="${col}${row}"><v>${n}</v></c>`;
const str = (col: string, row: number, v: string) => `<c r="${col}${row}" t="inlineStr"><is><t>${v}</t></is></c>`;

/** 虛構活頁簿：第 1 天付 400,000 元（支出明細一列），第 3 天收到 30,000 元理賠。 */
function book({ dailyTotalDay1 = 400000, skip = '' } = {}): Blob {
  const files = new Map<string, Uint8Array>();
  const names = NAMES.filter((n) => n !== skip);
  files.set('xl/workbook.xml', enc.encode(`<workbook xmlns:r="urn:relationships"><sheets>${names.map((n, i) => `<sheet name="${n}" r:id="r${i}"/>`).join('')}</sheets></workbook>`));
  files.set('xl/_rels/workbook.xml.rels', enc.encode(`<Relationships>${names.map((_, i) => `<Relationship Id="r${i}" Target="worksheets/s${i}.xml"/>`).join('')}</Relationships>`));
  names.forEach((name, i) => {
    let cells = '';
    if (name === NAMES[0]) {
      for (let day = 0; day < 365; day++) {
        const values = [46000 + day, day === 0 ? dailyTotalDay1 : 0, 0, 0, 0, day === 2 ? 30000 : 0];
        cells += `<row>${values.map((n, j) => num('ABCDEF'[j]!, day + 2, n)).join('')}</row>`;
      }
    }
    if (name === NAMES[1]) cells = `<row>${str('A', 1, '代碼')}${str('B', 1, '日期')}${str('C', 1, '金額')}</row><row>${str('A', 2, 'X001')}${num('B', 2, 46000)}${num('C', 2, 400000)}</row>`;
    files.set(`xl/worksheets/s${i}.xml`, enc.encode(`<worksheet><sheetData>${cells}</sheetData></worksheet>`));
  });
  return zipStore(files);
}

describe('zipStore / unzip', () => {
  it('打包後解得回同樣的內容', async () => {
    const files = new Map([['a.txt', enc.encode('你好')], ['b/c.xml', enc.encode('<x/>')]]);
    const out = await unzip(new Uint8Array(await zipStore(files).arrayBuffer()));
    expect([...out.keys()]).toEqual(['a.txt', 'b/c.xml']);
    expect(dec.decode(out.get('a.txt'))).toBe('你好');
  });

  it('不是 ZIP 就丟錯', async () => {
    await expect(unzip(enc.encode('not a zip at all, just text padding padding'))).rejects.toThrow(/\.xlsx/);
  });
});

describe('readBook', () => {
  it('讀出 365 天的交易，附上原始工作表列', async () => {
    const { days, start } = await readBook(book());
    expect(start).toBe(46000);
    expect(days).toHaveLength(365);
    const [entry] = days[0]!;
    expect(entry!.slice(0, 4)).toEqual(['medical', 400000, '支出明細 第2列', '收據或退款對帳']);
    expect(entry![4]).toMatchObject({ sheet: '支出明細', rowNumber: '2', headers: { A: '代碼', C: '金額' }, values: { C: '400000' } });
    expect(days[2]!.map((e) => e.slice(0, 2))).toEqual([['claim', -30000]]);
  });

  it('逐日合計和明細對不上就取消載入', async () => {
    await expect(readBook(book({ dailyTotalDay1: 1 }))).rejects.toThrow('第 1 天交易與逐日總額不一致');
  });

  it('缺工作表就丟錯', async () => {
    await expect(readBook(book({ skip: '住院高鐵' }))).rejects.toThrow('缺少工作表：住院高鐵');
  });
});

describe('addDashboards', () => {
  function original(): Blob {
    const files = new Map<string, Uint8Array>();
    files.set('[Content_Types].xml', enc.encode('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'));
    files.set('xl/workbook.xml', enc.encode('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="首年資金試算" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="1"/></workbook>'));
    files.set('xl/_rels/workbook.xml.rels', enc.encode('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'));
    files.set('xl/worksheets/sheet1.xml', enc.encode(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="7">${num('B', 7, 320000)}</row><row r="8">${num('B', 8, 20000)}</row></sheetData></worksheet>`));
    return zipStore(files);
  }

  it('加上補款首頁等六張工作表，原本的資金欄改成連到補款首頁', async () => {
    const out = await unzip(new Uint8Array(await (await addDashboards(original())).arrayBuffer()));
    const wb = dec.decode(out.get('xl/workbook.xml'));
    for (const name of ['補款首頁', '只求付清', '情境解讀', '支出證據分級', '評審說明', '首次使用測試']) expect(wb).toContain(`name="${name}"`);
    expect(wb).toContain('fullCalcOnLoad="1"');
    const base = dec.decode(out.get('xl/worksheets/sheet1.xml'));
    expect(base).toContain("<f>'補款首頁'!B2</f>");
    const home = [...out.keys()].find((k) => /plan2\.xml$/.test(k))!;
    expect(dec.decode(out.get(home))).toContain('<v>320000</v>');
    expect([...out.keys()].some((k) => k.startsWith('xl/charts/'))).toBe(true);
  });

  it('已經加過就原樣回傳；缺首年資金試算就丟錯', async () => {
    const once = await addDashboards(original());
    expect(await addDashboards(once)).toBe(once);
    await expect(addDashboards(book())).rejects.toThrow();
  });
});

describe('daysToCsv', () => {
  it('每筆交易一列：日序、類別、流出', () => {
    expect(daysToCsv([[['train', 1500]], [], [['claim', -42100]]])).toBe('day,category,outflow\n1,train,1500\n3,claim,-42100\n');
  });
});
