// Run in Node with playwright installed (or set PLAYWRIGHT_MODULE to its module path).
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const target = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname, '../ALL-Demo.html'))).href;
const chinese = /[\u3400-\u9fff]/u;
async function verify(browser) {
  const context = await browser.newContext({locale:'en-GB', offline:true, viewport:{width:1280,height:720}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.goto(target);
  const get = selector => page.locator(selector);
  const text = selector => get(selector).textContent();
  const view = id => get('#views button[data-view="'+id+'"]').click();
  const lang = async code => {
    const scope = await get('dialog[open]').count() ? 'dialog[open]' : 'header';
    await get(scope+' [data-lang="'+code+'"]').click();
    await page.waitForFunction(c => document.documentElement.lang.startsWith(c), code);
  };
  assert.match(await get('html').getAttribute('lang'), /^en/);
  assert.match(await text('.gapTotal'), /94,400/);
  await get('#zero').click();
  assert.match(await text('.gapTotal'), /74,400/);
  await get('.gapCard').click();
  await lang('zh');
  assert.match(await text('#evidenceTitle'), /176/);
  await lang('en');
  assert.match(await text('#proof'), /74,400/);
  await page.keyboard.press('Escape');
  assert.equal(await get('#zero').getAttribute('aria-pressed'), 'true');
  for (const id of ['summary','chart','ledger','risk','more']) {
    await view(id);
    const visible = await get('body').innerText();
    const residual = visible.replace(/繁體中文|中文/g,'').split('\n').filter(t => chinese.test(t));
    assert.deepEqual(residual,[],id+' untranslated lines: '+residual.join(' / '));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id+' overflow');
  }
  await view('risk');
  await get('#familyFee').fill('-1');
  assert.ok((await text('#familyResult')).trim());
  await get('#familyFee').fill('45000');
  assert.match(await text('#familyResult'), /25,000/);
  await view('summary');
  await get('#cases').selectOption('course');
  await get('#courseYears').fill('1.5');
  await lang('zh');
  assert.equal(await get('#courseYears').inputValue(), '1.5');
  await lang('en');
  assert.match(await text('#courseDialog'), /151,000/);
  await page.keyboard.press('Escape');
  // Generate a workbook in memory using only invented records. The original
  // worksheet identifiers and text are part of the import contract.
  const source = await page.evaluate(async () => {
    const names = ['逐日現金流－學保','支出明細','回診交通住宿','住院高鐵','家人陪病高鐵'];
    const files = new Map();
    const add = (name,xml) => files.set(name,new TextEncoder().encode(xml));
    add('xl/workbook.xml','<workbook xmlns:r="urn:relationships"><sheets>'+names.map((n,i)=>'<sheet name="'+n+'" r:id="r'+i+'"/>').join('')+'</sheets></workbook>');
    add('xl/_rels/workbook.xml.rels','<Relationships>'+names.map((_,i)=>'<Relationship Id="r'+i+'" Target="worksheets/s'+i+'.xml"/>').join('')+'</Relationships>');
    const number = (col,row,n) => '<c r="'+col+row+'"><v>'+n+'</v></c>';
    const string = (col,row,v) => '<c r="'+col+row+'" t="inlineStr"><is><t>'+v+'</t></is></c>';
    for (const [i] of names.entries()) {
      let cells = '';
      if (i===0) for (let day=0;day<365;day++) {
        const values = [46000+day, day===0?400000:0,0,0,0,0];
        cells += '<row>'+values.map((n,j)=>number('ABCDEF'[j],day+2,n)).join('')+'</row>';
      }
      if (i===1) cells='<row>'+string('A',1,'合成欄名')+'</row><row>'+string('A',2,'合成交易')+number('B',2,46000)+number('C',2,400000)+string('D',2,'合成備註')+'</row>';
      add('xl/worksheets/s'+i+'.xml','<worksheet><sheetData>'+cells+'</sheetData></worksheet>');
    }
    return Array.from(new Uint8Array(await zipStore(files).arrayBuffer()));
  });
  await view('more');
  await get('#file').setInputFiles({name:'synthetic.xlsx',mimeType:'application/octet-stream',buffer:Buffer.from(source)});
  await page.waitForFunction(()=>document.querySelector('#cases').value==='local');
  await view('summary');
  await get('.gapCard').click();
  assert.match(await text('#proof'),/支出明細/);
  for (const original of ['合成欄名','合成交易','合成備註']) assert.ok((await text('#proof')).includes(original),original);
  await lang('zh');
  assert.match(await text('#proof'),/支出明細/);
  for (const original of ['合成欄名','合成交易','合成備註']) assert.ok((await text('#proof')).includes(original),original);
  await page.keyboard.press('Escape');
  await page.reload();
  assert.match(await get('html').getAttribute('lang'), /^zh/);
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  assert.deepEqual(errors,[]);
  await context.close();
  const restricted = await browser.newContext({locale:'fr-FR',offline:true});
  await restricted.addInitScript(() => {
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Unavailable','SecurityError')}});
  });
  const fallback = await restricted.newPage();
  await fallback.goto(target);
  assert.match(await fallback.locator('html').getAttribute('lang'),/^zh/);
  await fallback.locator('header [data-lang="en"]').click();
  assert.match(await fallback.locator('html').getAttribute('lang'),/^en/);
  await restricted.close();
}
(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge'});
  try { await verify(browser); console.log('Bilingual offline UI verified at 1280 x 720, 100% zoom.'); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
