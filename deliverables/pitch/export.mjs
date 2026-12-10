#!/usr/bin/env node
// 把 deliverables/pitch/index.html 填入佔位符後匯出成 deliverables/WannaLive-Pitch.pdf。
//
// 用法（在 deliverables/ 底下）：
//   pnpm install --ignore-workspace      # 第一次執行前
//   node pitch/export.mjs                # 讀 pitch/placeholders.json（沒有就保留佔位符並警告）
//   node pitch/export.mjs --png          # 另外輸出每頁 PNG 到 pitch/dist/slides/，方便檢查
//   node pitch/export.mjs --strict       # 還有沒填的佔位符就失敗（正式交件前用）
//
// 產物：
//   pitch/dist/index.html   填好佔位符、可直接上台播放的版本（含 qr-wannalive.png）
//   ../WannaLive-Pitch.pdf  一頁一張投影片、1920×1080、字型內嵌
import { readFile, writeFile, mkdir, copyFile, access } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const args = new Set(process.argv.slice(2));
const dist = join(here, 'dist');
const outPdf = resolve(here, '..', 'WannaLive-Pitch.pdf');
const EXPECTED_SLIDES = 8;

const exists = (p) => access(p).then(() => true, () => false);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** TEAM 可以是陣列 [{ name, role, work }]，會轉成卡片；也可以是一段 HTML 字串。 */
function renderTeam(team) {
  if (typeof team === 'string') return team;
  return team
    .map((m) => `<div class="team-card"><div class="name">${esc(m.name)}</div><div class="role">${esc(m.role)}</div>${m.work ? `<div class="work">${esc(m.work)}</div>` : ''}</div>`)
    .join('');
}

async function main() {
  let html = await readFile(join(here, 'index.html'), 'utf8');
  const valuesPath = join(here, 'placeholders.json');
  const values = (await exists(valuesPath)) ? JSON.parse(await readFile(valuesPath, 'utf8')) : {};
  if (!Object.keys(values).length) console.warn('⚠ 找不到 pitch/placeholders.json，佔位符會原樣出現在 PDF。可參考 placeholders.example.json。');

  for (const [key, value] of Object.entries(values)) {
    if (key.startsWith('_')) continue;
    const rendered = key === 'TEAM' ? renderTeam(value) : esc(value);
    html = html.split(`{{${key}}}`).join(rendered);
  }
  // 沒填的 TEAM 顯示成醒目的虛線框，而不是一行小字
  html = html.replace('<div class="team-grid reveal d2">{{TEAM}}</div>', '<div class="team-grid reveal d2"><div class="placeholder">{{TEAM}}</div></div>');

  const left = [...new Set(html.match(/\{\{[A-Z_]+\}\}/g) ?? [])];
  if (left.length) {
    console.warn(`⚠ 尚未填寫的佔位符：${left.join('、')}`);
    if (args.has('--strict')) process.exit(1);
  }

  await mkdir(dist, { recursive: true });
  await writeFile(join(dist, 'index.html'), html);
  await copyFile(join(here, 'qr-wannalive.png'), join(dist, 'qr-wannalive.png'));
  // 線上版：同一份填好的動態簡報部署在 wannalive.yijiun.com/deck/。
  const deck = join(here, '..', '..', 'apps', 'site', 'public', 'deck');
  await mkdir(deck, { recursive: true });
  await writeFile(join(deck, 'index.html'), html);
  await copyFile(join(here, 'qr-wannalive.png'), join(deck, 'qr-wannalive.png'));

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(dist, 'index.html')).href, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    document.documentElement.classList.add('is-exporting');
    document.querySelectorAll('.slide').forEach((s) => s.classList.add('active', 'visible'));
    await document.fonts.ready;
  });
  const fontsOk = await page.evaluate(() => ({
    sans: document.fonts.check('700 32px "Noto Sans TC"'),
    serif: document.fonts.check('900 32px "Noto Serif TC"'),
    en: document.fonts.check('italic 32px "Fraunces"'),
  }));
  console.log('字型載入（Google Fonts，失敗時退回系統 PingFang TC／Songti TC）：', fontsOk);

  const slideCount = await page.locator('.slide').count();
  if (slideCount !== EXPECTED_SLIDES) throw new Error(`投影片數量是 ${slideCount}，預期 ${EXPECTED_SLIDES}`);

  if (args.has('--png')) {
    await mkdir(join(dist, 'slides'), { recursive: true });
    for (let i = 0; i < slideCount; i++) {
      await page.evaluate((k) => {
        document.querySelectorAll('.slide').forEach((s, j) => s.classList.toggle('active', j === k));
        document.querySelectorAll('.slide').forEach((s, j) => s.style.zIndex = j === k ? '2' : '0');
      }, i);
      await page.locator('#deckStage').screenshot({ path: join(dist, 'slides', `${String(i + 1).padStart(2, '0')}.png`) });
    }
    await page.evaluate(() => document.querySelectorAll('.slide').forEach((s) => s.style.zIndex = ''));
  }

  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  await writeFile(outPdf, pdf);
  await browser.close();

  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  console.log(`✓ ${outPdf}（${pages} 頁，${(pdf.length / 1024 / 1024).toFixed(2)} MB）`);
  if (pages !== EXPECTED_SLIDES) throw new Error(`PDF 頁數是 ${pages}，預期 ${EXPECTED_SLIDES}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
