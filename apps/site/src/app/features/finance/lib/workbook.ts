// 讀寫舊版「治療首年家庭準備金」私人活頁簿（.xlsx）。移植自舊版 ALL-Demo.html 的 readBook／addDashboards。
// 全程在使用者的瀏覽器處理：檔案不上傳、不存進伺服器，也不寫進 repo。
// 只讀模型用到的五張工作表，逐日核對交易合計與「逐日現金流－學保」一致才接受。
import type { DayEntry, SourceRow } from '@wannalive/finance';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const dec = new TextDecoder();
const enc = new TextEncoder();

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** 解開 ZIP（只支援不壓縮與 deflate，.xlsx 只會用到這兩種）。 */
export async function unzip(data: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = (i: number) => view.getUint16(i, true);
  const u32 = (i: number) => view.getUint32(i, true);
  let end = data.length - 22;
  while (end >= Math.max(0, data.length - 65557) && u32(end) !== 0x06054b50) end--;
  if (end < 0 || u32(end) !== 0x06054b50) throw new Error('請選取標準 .xlsx 活頁簿');
  let pos = u32(end + 16);
  const files = new Map<string, Uint8Array>();
  for (let i = 0; i < u16(end + 10); i++) {
    if (u32(pos) !== 0x02014b50) throw new Error('無法讀取活頁簿目錄');
    const n = u16(pos + 28);
    const name = dec.decode(data.slice(pos + 46, pos + 46 + n));
    const at = u32(pos + 42);
    const start = at + 30 + u16(at + 26) + u16(at + 28);
    const bytes = data.slice(start, start + u32(pos + 20));
    const method = u16(pos + 10);
    if (method !== 0 && method !== 8) throw new Error('壓縮方式無法支援');
    files.set(name, method === 0 ? bytes : await inflate(bytes));
    pos += 46 + n + u16(pos + 30) + u16(pos + 32);
  }
  return files;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, v) => {
  for (let j = 0; j < 8; j++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
  return v >>> 0;
});

/** 打包成不壓縮的 ZIP（.xlsx）。 */
export function zipStore(files: Map<string, Uint8Array>): Blob {
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  let size = 0;
  const header = (len: number, fields: (readonly [number, number] | readonly [number, number, 4])[]) => {
    const b = new Uint8Array(len);
    const v = new DataView(b.buffer);
    for (const [i, n, k] of fields) {
      if (k === 4) v.setUint32(i, n, true);
      else v.setUint16(i, n, true);
    }
    return b;
  };
  for (const [name, b] of files) {
    const n = enc.encode(name);
    let crc = 0xffffffff;
    for (const x of b) crc = CRC_TABLE[(crc ^ x) & 255]! ^ (crc >>> 8);
    crc = (crc ^ 0xffffffff) >>> 0;
    const local = header(30, [[0, 0x04034b50, 4], [4, 20], [6, 2048], [12, 33], [14, crc, 4], [18, b.length, 4], [22, b.length, 4], [26, n.length]]);
    const central = header(46, [[0, 0x02014b50, 4], [4, 20], [6, 20], [8, 2048], [14, 33], [16, crc, 4], [20, b.length, 4], [24, b.length, 4], [28, n.length], [42, offset, 4]]);
    parts.push(local, n, b);
    directory.push(central, n);
    size += 46 + n.length;
    offset += 30 + n.length + b.length;
  }
  const endRecord = header(22, [[0, 0x06054b50, 4], [8, files.size], [10, files.size], [12, size, 4], [16, offset, 4]]);
  return new Blob([...parts, ...directory, endRecord] as BlobPart[], { type: XLSX_MIME });
}

const parseXml = (bytes: Uint8Array) => new DOMParser().parseFromString(dec.decode(bytes), 'application/xml');
const resolvePart = (target: string) => new URL(target, 'https://local.invalid/xl/workbook.xml').pathname.slice(1);

type Cell = string | number | null;
type Row = Record<string, Cell>;

export interface Workbook {
  /** 365 天的交易，第 0 項是第 1 天 */
  days: DayEntry[][];
  /** 第 1 天的 Excel 日期序號 */
  start: number;
}

/** 讀舊版私人活頁簿，轉成 365 天的逐日交易。格式不符或逐日合計對不上就丟錯，不載入。 */
export async function readBook(file: Blob): Promise<Workbook> {
  const files = await unzip(new Uint8Array(await file.arrayBuffer()));
  const part = (k: string) => {
    const b = files.get(k);
    if (!b) throw new Error('缺少工作表');
    return parseXml(b);
  };
  const book = part('xl/workbook.xml');
  const rels = part('xl/_rels/workbook.xml.rels');
  const target: Record<string, string> = {};
  for (const x of rels.getElementsByTagName('Relationship')) target[x.getAttribute('Id') ?? ''] = x.getAttribute('Target') ?? '';
  const sheet: Record<string, string> = {};
  for (const x of book.getElementsByTagName('sheet')) {
    const id = x.getAttribute('r:id') ?? x.getAttributeNS(REL_NS, 'id') ?? '';
    if (target[id]) sheet[x.getAttribute('name') ?? ''] = resolvePart(target[id]);
  }
  const strings: string[] = [];
  if (files.has('xl/sharedStrings.xml')) for (const x of part('xl/sharedStrings.xml').getElementsByTagName('si')) strings.push(x.textContent ?? '');

  const originalRows = new WeakMap<Row, SourceRow>();
  const table = (name: string): Record<string, Row> => {
    const path = sheet[name];
    if (!path || !files.has(path)) throw new Error(`缺少工作表：${name}`);
    const rows: Record<string, Row> = {};
    const source: Record<string, Record<string, string>> = {};
    for (const cell of part(path).getElementsByTagName('c')) {
      const m = (cell.getAttribute('r') ?? '').match(/^([A-Z]+)(\d+)$/);
      if (!m) continue;
      const [, column, rowNumber] = m as unknown as [string, string, string];
      const value = cell.getElementsByTagName('v')[0]?.textContent;
      const type = cell.getAttribute('t');
      let original = value ?? '';
      if (type === 's') original = strings[Number(value)] ?? '';
      if (type === 'inlineStr') original = Array.from(cell.getElementsByTagName('t'), (n) => n.textContent ?? '').join('');
      source[rowNumber] ??= {};
      rows[rowNumber] ??= {};
      source[rowNumber][column] = original;
      rows[rowNumber][column] = type === 'inlineStr' || type === 's' || type === 'str' ? original : value == null || value === '' ? null : Number(value);
    }
    const headers = source['1'] ?? {};
    for (const [rowNumber, row] of Object.entries(rows)) originalRows.set(row, { sheet: name, rowNumber, headers, values: source[rowNumber] ?? {} });
    return rows;
  };

  const [daily, med, op, pt, fam] = ['逐日現金流－學保', '支出明細', '回診交通住宿', '住院高鐵', '家人陪病高鐵'].map(table) as [
    Record<string, Row>,
    Record<string, Row>,
    Record<string, Row>,
    Record<string, Row>,
    Record<string, Row>,
  ];
  const start = daily['2']?.A;
  if (typeof start !== 'number' || !Number.isInteger(start)) throw new Error('請先在 Excel 重算並儲存原檔');
  const days: DayEntry[][] = Array.from({ length: 365 }, () => []);
  const add = (date: Cell | undefined, c: string, a: Cell | undefined, ref: string, grade: string, row: Row) => {
    if (typeof date !== 'number' || !Number.isInteger(date) || date < start || date >= start + 365) return;
    if (typeof a !== 'number' || !Number.isFinite(a) || a === 0) return;
    days[date - start]!.push([c, a, ref, grade, originalRows.get(row)]);
  };
  for (const [i, x] of Object.entries(med)) {
    const code = String(x.A ?? '');
    const cat = code === 'E005-04' ? 'collection' : code.startsWith('E005-') ? 'pair' : 'medical';
    const grade = code === 'E001' || code === 'E004' || code.startsWith('E005-') ? '收據金額／付款日依個案核對' : '收據或退款對帳';
    add(x.B, cat, x.C, `支出明細 第${i}列`, grade, x);
  }
  for (const [i, x] of Object.entries(op)) {
    for (const [date, cat, amount] of [
      [x.E, 'train', x.F],
      [x.E, 'hotel', x.G],
      [x.A, 'reg', x.H],
      [x.A, 'train', x.I],
    ] as const) {
      add(date, cat, amount, `回診交通住宿 第${i}列`, cat === 'hotel' ? '行程與房價推估' : '就醫紀錄／依認列規則計價', x);
    }
  }
  for (const [data, cat, title] of [
    [pt, 'train', '住院高鐵'],
    [fam, 'family', '家人陪病高鐵'],
  ] as const) {
    for (const [i, x] of Object.entries(data)) {
      const grade = cat === 'family' && +i >= 17 && +i <= 19 ? '本人確認日期／票價試算' : '依住院或輪值行程推算';
      add(x.B, cat, x.C, `${title} 第${i}列`, grade, x);
      add(x.D, cat, x.E, `${title} 第${i}列`, grade, x);
    }
  }
  for (let i = 0; i < 365; i++) {
    const row = daily[String(i + 2)];
    const nums = (['B', 'C', 'D', 'E', 'F'] as const).map((k) => row?.[k]);
    if (!row || row.A !== start + i || nums.some((v) => typeof v !== 'number' || !Number.isFinite(v))) throw new Error('逐日值不全，請在 Excel 重算並儲存');
    const [b, c, d, e, f] = nums as number[];
    if (days[i]!.reduce((v, t) => v + t[1], 0) !== b! + c! + d! + e!) throw new Error(`第 ${i + 1} 天交易與逐日總額不一致，已取消載入`);
    add(row.A, 'claim', -f!, `逐日現金流 第${i + 2}列／理賠明細`, '給付通知與匯入日已核對', row);
  }
  return { days, start };
}

// ---------- 另存私人副本：在原活頁簿加上補款首頁、只求付清、情境解讀等工作表 ----------

const xe = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
type SheetCell = string | number | null | undefined;

function makeSheet(rows: SheetCell[][], cols: number[], links: [string, string][] = [], bars: [string, string][] = []): string {
  const data = rows
    .map(
      (cells, i) =>
        `<row r="${i + 1}">${cells
          .map((x, j) => {
            if (x == null) return '';
            const ref = String.fromCharCode(65 + j) + (i + 1);
            if (typeof x === 'number') return `<c r="${ref}"><v>${x}</v></c>`;
            if (x[0] === '=') return `<c r="${ref}"><f>${xe(x.slice(1))}</f></c>`;
            return `<c r="${ref}" t="inlineStr"><is><t>${xe(x)}</t></is></c>`;
          })
          .join('')}</row>`,
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><cols>${cols
    .map((v, i) => `<col min="${i + 1}" max="${i + 1}" width="${v}" customWidth="1"/>`)
    .join('')}</cols><sheetData>${data}</sheetData>${bars
    .map(([a, color], i) => `<conditionalFormatting sqref="${a}"><cfRule type="dataBar" priority="${i + 1}"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="${color}"/></dataBar></cfRule></conditionalFormatting>`)
    .join('')}${links.length ? `<hyperlinks>${links.map(([ref, to]) => `<hyperlink ref="${ref}" location="${xe(to)}"/>`).join('')}</hyperlinks>` : ''}<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>`;
}

function chartParts(name: string, idx: number, fileName: string): [string, string, string?][] {
  const d = 'http://schemas.openxmlformats.org/drawingml/2006/';
  const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const relation = (id: string, type: string, target: string) =>
    `<Relationships xmlns="${pkg}"><Relationship Id="${id}" Type="${REL_NS}/${type}" Target="${target}"/></Relationships>`;
  let draw = `<xdr:wsDr xmlns:xdr="${d}spreadsheetDrawing" xmlns:a="${d}main"><xdr:twoCellAnchor>`;
  for (const [tag, col, row] of [
    ['from', 4, 0],
    ['to', 11, 11],
  ] as const) {
    draw += `<xdr:${tag}><xdr:col>${col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:${tag}>`;
  }
  draw += `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="日終資金比較"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${d}chart"><c:chart xmlns:c="${d}chart" xmlns:r="${REL_NS}" r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`;
  let ser = '';
  for (const [i, [col, title, color]] of (
    [
      ['G', '不補款', 'B55643'],
      ['J', '依清單補款', '0B7669'],
      ['L', '所選門檻', '6B5795'],
    ] as const
  ).entries()) {
    ser += `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${title}</c:v></c:tx><c:spPr><a:ln w="22000"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:ln></c:spPr><c:cat><c:numRef><c:f>${name}!$E$14:$E$379</c:f></c:numRef></c:cat><c:val><c:numRef><c:f>${name}!$${col}$14:$${col}$379</c:f></c:numRef></c:val></c:ser>`;
  }
  const graph = `<c:chartSpace xmlns:c="${d}chart" xmlns:a="${d}main"><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/><c:lineChart><c:grouping val="standard"/>${ser}<c:axId val="1"/><c:axId val="2"/></c:lineChart><c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="b"/><c:tickLblPos val="low"/><c:crossAx val="2"/><c:crosses val="autoZero"/><c:tickLblSkip val="60"/></c:catAx><c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:crossAx val="1"/><c:crosses val="autoZero"/></c:valAx></c:plotArea><c:legend><c:legendPos val="b"/><c:layout/></c:legend><c:plotVisOnly val="1"/></c:chart></c:chartSpace>`;
  const base = `cashPlan${idx}`;
  return [
    [`xl/worksheets/_rels/${fileName}.rels`, relation('rIdChart', 'drawing', `../drawings/${base}.xml`)],
    [`xl/drawings/${base}.xml`, draw, 'application/vnd.openxmlformats-officedocument.drawing+xml'],
    [`xl/drawings/_rels/${base}.xml.rels`, relation('rId1', 'chart', `../charts/${base}.xml`)],
    [`xl/charts/${base}.xml`, graph, 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml'],
  ];
}

function dashboard(isKeep: boolean, u: number, l: number): string {
  const source = "'首年資金試算'!";
  const rows: SheetCell[][] = [
    ['家庭首年準備金', isKeep ? '守住保留餘額' : '只求付清'],
    ['目前可用資金', isKeep ? u : "='補款首頁'!B2"],
    ['保留餘額', isKeep ? l : "='補款首頁'!B3"],
    ['▶ 守住保留餘額', '▶ 只求付清', '調整個案支出條件', '假設多花一筆錢'],
    ['所選門檻', isKeep ? '=B3' : 0],
    ['一次備齊所需', '=B5+MAX(0,B2-MIN(G14:G379))'],
    ['下一次補款', '=IF(COUNTIF(I14:I379,">0")=0,"全年足夠",INDEX(A14:A379,1)&"・"&TEXT(INDEX(B14:B379,1),"#,##0")&" 元")'],
    ['全年補款合計', '=SUM(I14:I379)', '代回清單驗算', '=IF(MIN(J14:J379)>=B5,"全年達標","請檢查")'],
    ['守住保留餘額需備', "='補款首頁'!B6", '只求付清需備', "='只求付清'!B6"],
    ['查看支出證據', '一頁模型說明', '首次使用測試'],
    ['學生團保沿用本案實際金額與入帳日。費用開關只調整支出。'],
    ['左側只列需要補款的日期；右側為含期初的逐日驗算。'],
    ['補款日期', '本次金額', '補後餘額', '當日交易', '日序', '日期', '未補款餘額', '累計補款', '本次補入', '已補款餘額', '清單序號', '所選門檻'],
  ];
  for (let i = 0; i < 366; i++) {
    const t = 14 + i;
    const old = 17 + i;
    const match = `MATCH(ROWS($A$14:A${t}),$K$14:$K$379,0)`;
    rows.push([
      `=IFERROR(INDEX($F$14:$F$379,${match}),"")`,
      `=IFERROR(INDEX($I$14:$I$379,${match}),"")`,
      `=IFERROR(INDEX($J$14:$J$379,${match}),"")`,
      `=IF(A${t}="","",IF(A${t}="期初","期初未達門檻",HYPERLINK("#'首年資金試算'!A"&(16+${match}),"查看當日支出")))`,
      i,
      i ? `=TEXT(${source}A${old},"yyyy/mm/dd")` : '期初',
      i ? `=${source}C${old}` : '=B2',
      i ? `=MAX(H${t - 1},$B$5-G${t})` : '=MAX(0,$B$5-G14)',
      i ? `=H${t}-H${t - 1}` : '=H14',
      `=G${t}+H${t}`,
      `=IF(I${t}>0,COUNTIF($I$14:I${t},">0"),"")`,
      '=$B$5',
    ]);
  }
  return makeSheet(
    rows,
    [29, 22, 22, 24, 9, 17, 19, 17, 18, 19, 12],
    [
      ['A4', "'補款首頁'!A1"],
      ['B4', "'只求付清'!A1"],
      ['C4', "'首年資金試算'!A2"],
      ['D4', "'情境解讀'!A1"],
      ['A10', "'支出證據分級'!A1"],
      ['B10', "'評審說明'!A1"],
      ['C10', "'首次使用測試'!A1"],
    ],
    [
      ['B14:B379', 'FF8BBAB0'],
      ['J14:J379', 'FFA0D6AB'],
    ],
  );
}

function extraSheets(): [string, string][] {
  return [
    [
      '情境解讀',
      makeSheet(
        [
          ['假設多花一筆錢', '編輯金額及權重'],
          ['採用門檻', '守住保留餘額'],
          ['一次備齊（自選條件）', "='補款首頁'!B6"],
          ['情境結果', '=IF(風險假設!B8<>"有效","請檢查假設",SUMPRODUCT(--(風險假設!D3:D5>補款首頁!B2),--(風險假設!C3:C5>0))&" 種曾低於保留餘額，共 "&COUNTIF(風險假設!C3:C5,">0")&" 種有權重的情境")'],
          ['加權不足機率', '=IF(風險假設!B8="有效",TEXT(首年資金試算!E11,"0%"),"請檢查假設")'],
          ['給定容許機率的目標準備金', "='風險假設'!B10"],
          ['示範權重無法估計所有病友的風險。'],
          ['返回補款首頁'],
        ],
        [37, 72],
        [
          ['B1', "'風險假設'!A1"],
          ['A8', "'補款首頁'!A1"],
        ],
      ),
    ],
    [
      '支出證據分級',
      makeSheet(
        [
          ['支出或收入', '金額依據', '日期或估計依據', '原明細'],
          ['住院繳費及退款', '收據／費用證明／退款對帳', '第一次付清日及退款日依本人確認', '查看明細'],
          ['配對與採集', '四張收據', '按已核對的匯款日', '查看明細'],
          ['回診掛號與交通', '就醫紀錄、單價及行程試算', '回程依就醫日，去程按行程推估', '查看明細'],
          ['回診住宿', '住宿晚數乘估計房價', '回診行程推估', '查看明細'],
          ['住院高鐵', '票價與住院行程試算', '依入院及出院日期', '查看明細'],
          ['家人陪病高鐵', '依單程票價試算', '週末依規則推估，第三次六張依本人確認', '查看明細'],
          ['學生團保', '給付通知及核對金額', '前四筆依匯入敘述，期後一筆另依本人確認', '查看明細'],
          ['返回補款首頁'],
        ],
        [27, 40, 55, 16],
        ['支出明細', '支出明細', '回診交通住宿', '回診交通住宿', '住院高鐵', '家人陪病高鐵', '理賠明細']
          .map((n, i): [string, string] => [`D${i + 2}`, `'${n}'!A1`])
          .concat([['A9', "'補款首頁'!A1"]]),
      ),
    ],
    [
      '評審說明',
      makeSheet(
        [
          ['ALL 治療首年｜家庭增額現金需求'],
          ['期間涵蓋 365 天，u 是期初資金；L 是一直保留在帳上的保留餘額。'],
          ['支出按消費日，理賠按實際入帳日，退款降低支出。每日結束後判定。'],
          ['日終餘額嚴格低於 L 代表動用保留餘額，嚴格低於零代表付款缺口。相等仍足夠。'],
          ['D(t) 是累計支出減入帳，D(0)=0。最低資金 K=L+max D(t)。'],
          ['分期策略在每次日終將餘額補至門檻。後續各日計入已補款項。'],
          ['情境假設只改變附加支出。P(K>u) 為路徑加權結果，目標資金取 K 的加權分位數。'],
          ['支出範圍來自單一個案；切換費用仍沿用本案學生團保。日內墊款需要交易時序。'],
          ['比較圖與逐日交易'],
          ['返回補款首頁'],
        ],
        [105],
        [
          ['A9', "'首年資金試算'!A1"],
          ['A10', "'補款首頁'!A1"],
        ],
      ),
    ],
    [
      '首次使用測試',
      makeSheet(
        [
          ['參與者代碼', '任務', '完成情形', '耗時（秒）', '首次卡住之處', '是否需提示'],
          ['', '輸入資金及保留餘額'],
          ['', '找出下一次補款日期與金額'],
          ['', '切換策略並查回當日支出'],
          ['', '說明給定情境的不足機率'],
          ['請在首次使用者實際操作後填寫。'],
        ],
        [21, 35, 20, 16, 35, 18],
      ),
    ],
  ];
}

/**
 * 另存私人副本：保留原活頁簿全部內容，加上「補款首頁」「只求付清」等工作表與比較圖，
 * 並把原本的可用資金、保留餘額改成連到補款首頁。已經加過就原樣回傳。
 */
export async function addDashboards(file: Blob): Promise<Blob> {
  const all = await unzip(new Uint8Array(await file.arrayBuffer()));
  const parse = (k: string) => {
    const b = all.get(k);
    if (!b) throw new Error(`活頁簿缺少 ${k}`);
    return parseXml(b);
  };
  const ser = new XMLSerializer();
  const put = (k: string, s: string) => all.set(k, enc.encode(s));
  const wk = 'xl/workbook.xml';
  const rk = 'xl/_rels/workbook.xml.rels';
  const ck = '[Content_Types].xml';
  const wb = parse(wk);
  const rel = parse(rk);
  const ct = parse(ck);
  const sheets = wb.getElementsByTagName('sheets')[0]!;
  const old = [...wb.getElementsByTagName('sheet')];
  const names = old.map((x) => x.getAttribute('name'));
  if (names.includes('補款首頁') && names.includes('只求付清')) return file;
  if (names.includes('補款首頁')) throw new Error('原檔含未完成的補款首頁，請核對工作表');
  const base = old.find((x) => x.getAttribute('name') === '首年資金試算');
  if (!base) throw new Error('缺少首年資金試算');
  const baseId = base.getAttributeNS(REL_NS, 'id') ?? base.getAttribute('r:id');
  const tar = [...rel.documentElement.children].find((x) => x.getAttribute('Id') === baseId)?.getAttribute('Target');
  if (!tar) throw new Error('缺少首年資金試算');
  const bp = resolvePart(tar);
  const bx = parse(bp);
  const cell = (addr: string) => [...bx.getElementsByTagName('c')].find((c) => c.getAttribute('r') === addr);
  const num = (addr: string) => Number(cell(addr)?.getElementsByTagName('v')[0]?.textContent ?? Number.NaN);
  const u = num('B7');
  const l = num('B8');
  if (![u, l].every((v) => Number.isFinite(v) && v >= 0)) throw new Error('原始輸入值無效');
  const ns = bx.documentElement.namespaceURI;
  const linkCell = (a: string, to: string) => {
    const c = cell(a)!;
    const v = c.getElementsByTagName('v')[0] ?? null;
    const f = c.getElementsByTagName('f')[0] ?? bx.createElementNS(ns, 'f');
    f.textContent = to;
    c.insertBefore(f, v);
  };
  linkCell('B7', "'補款首頁'!B2");
  linkCell('B8', "'補款首頁'!B3");
  const c3 = cell('A3');
  if (c3) {
    c3.replaceChildren();
    c3.setAttribute('t', 'inlineStr');
    const is = bx.createElementNS(ns, 'is');
    const t = bx.createElementNS(ns, 't');
    t.textContent = '納入本案配對與採集費';
    is.appendChild(t);
    c3.appendChild(is);
  }
  put(bp, ser.serializeToString(bx));
  const defs: [string, string][] = [['補款首頁', dashboard(true, u, l)], ['只求付清', dashboard(false, u, l)], ...extraSheets()];
  let id = Math.max(...old.map((x) => Number(x.getAttribute('sheetId')))) + 1;
  const append = (doc: Document, parent: Element, name: string, attrs: Record<string, string>) => {
    const n = doc.createElementNS(parent.namespaceURI, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent.append(n);
    return n;
  };
  for (const [i, [name, sheetBody]] of defs.entries()) {
    let body = sheetBody;
    let key = `worksheets/plan${id}.xml`;
    let rid = `rIdPlan${id}`;
    while (all.has(`xl/${key}`) || [...rel.documentElement.children].some((n) => n.getAttribute('Id') === rid)) {
      id++;
      key = `worksheets/plan${id}.xml`;
      rid = `rIdPlan${id}`;
    }
    const n = append(wb, sheets, 'sheet', { name, sheetId: String(id) });
    n.setAttributeNS(REL_NS, 'r:id', rid);
    append(rel, rel.documentElement, 'Relationship', { Id: rid, Type: `${REL_NS}/worksheet`, Target: key });
    append(ct, ct.documentElement, 'Override', { PartName: `/xl/${key}`, ContentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml' });
    if (i < 2) {
      body = body.replace('</worksheet>', `<drawing xmlns:r="${REL_NS}" r:id="rIdChart"/></worksheet>`);
      for (const [path, part, contentType] of chartParts(name, id, key.split('/').pop()!)) {
        put(path, part);
        if (contentType) append(ct, ct.documentElement, 'Override', { PartName: `/${path}`, ContentType: contentType });
      }
    }
    put(`xl/${key}`, body);
    id++;
  }
  const view = wb.getElementsByTagName('workbookView')[0];
  if (view) {
    view.setAttribute('activeTab', String(old.length));
    view.setAttribute('firstSheet', String(old.length));
  }
  const calc = wb.getElementsByTagName('calcPr')[0];
  if (calc) {
    calc.setAttribute('fullCalcOnLoad', '1');
    calc.setAttribute('forceFullCalc', '1');
    calc.setAttribute('calcMode', 'auto');
  }
  for (const x of [...rel.documentElement.children]) {
    if (!x.getAttribute('Type')?.endsWith('/calcChain')) continue;
    const path = resolvePart(x.getAttribute('Target') ?? '');
    all.delete(path);
    x.remove();
    for (const v of [...ct.documentElement.children]) if (v.getAttribute('PartName') === `/${path}`) v.remove();
  }
  put(wk, ser.serializeToString(wb));
  put(rk, ser.serializeToString(rel));
  put(ck, ser.serializeToString(ct));
  return zipStore(all);
}

/** 個案展示資料：去識別化後的相對日交易，存成 CSV（不含日期與原始明細）。 */
export function daysToCsv(days: readonly (readonly DayEntry[])[]): string {
  const lines = ['day,category,outflow'];
  days.forEach((entries, i) => {
    for (const [k, v] of entries) lines.push(`${i + 1},${k},${v}`);
  });
  return `${lines.join('\n')}\n`;
}

/** 下載檔案（瀏覽器端）。 */
export function download(name: string, body: BlobPart | Blob, mime: string): void {
  const blob = body instanceof Blob ? body : new Blob([body], { type: mime });
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
