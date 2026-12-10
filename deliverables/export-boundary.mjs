#!/usr/bin/env node
// 把 deliverables/system-boundary.md 排成一頁 A4，輸出 deliverables/WannaLive-System-Boundary.pdf。
//
// 用法（在 deliverables/ 底下）：
//   pnpm install --ignore-workspace
//   node export-boundary.mjs
//
// 截圖：「## 畫面」段落裡的圖片路徑（screenshots/*.png）存在就放進去，不存在就畫成虛線佔位框。
// 一頁放不下時會自動縮小字級（最小 7px），還是放不下就報錯。
import { readFile, writeFile, access, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from 'marked';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const exists = (p) => access(p).then(() => true, () => false);
const A4_HEIGHT_PX = 1122; // 297mm @ 96dpi

const md = await readFile(join(here, 'system-boundary.md'), 'utf8');
const [bodyMd, shotsMd = ''] = md.split(/^## 畫面\s*$/m);
const [titleLine, ...rest] = bodyMd.trim().split('\n');
const title = titleLine.replace(/^#\s*/, '');
const bodyHtml = marked.parse(rest.join('\n'));

const shots = [...shotsMd.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)].map((m) => ({ alt: m[1], src: m[2] }));
let present = 0;
const shotHtml = (await Promise.all(shots.map(async ({ alt, src }) => {
  if (await exists(join(here, src))) {
    present++;
    return `<figure><img src="${pathToFileURL(join(here, src)).href}" alt="${alt}"><figcaption>${alt}</figcaption></figure>`;
  }
  return `<figure class="missing"><div class="ph"><span>截圖待補<br><code>${src}</code></span></div><figcaption>${alt}</figcaption></figure>`;
}))).join('');
if (present < 3) console.warn(`⚠ 目前只有 ${present} 張截圖（規定 3–5 張），缺的會畫成佔位框。`);

const logo = (await readFile(join(here, '..', 'packages', 'brand', 'logo.svg'), 'utf8')).replace('fill="currentColor"', 'fill="#2a1e17"');

const html = `<!DOCTYPE html><html lang="zh-TW"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:wght@600&family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@900&display=swap">
<style>
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
:root { --fs: 10px; --sunrise: #f26b3a; --gold: #f7b32b; --text: #2a1e17; --muted: #7a6a5f; --border: #f0dccb; --surface: #fff1e4; --alert: #d64545; }
html, body { width: 210mm; background: #fff8f1; }
body { font-family: "Noto Sans TC", "PingFang TC", sans-serif; color: var(--text); font-size: var(--fs); line-height: 1.55; padding: 9mm 11mm 8mm; }
header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid var(--sunrise); padding-bottom: 2.4mm; margin-bottom: 3mm; }
header svg { height: 9mm; width: auto; }
header h1 { font-family: "Noto Serif TC", serif; font-weight: 900; font-size: calc(var(--fs) * 2); letter-spacing: .04em; }
.lead { background: linear-gradient(90deg, #ffe9d4, transparent); border-left: 3px solid var(--sunrise); padding: 1.6mm 3mm; font-weight: 500; margin-bottom: 2.6mm; }
.cols { column-count: 2; column-gap: 7mm; }
h2 { font-size: calc(var(--fs) * 1.25); color: #d9531f; margin: 2.2mm 0 1.2mm; break-after: avoid; }
h2:first-child { margin-top: 0; }
ul { padding-left: 1.2em; } li { margin: .5mm 0; } li::marker { color: var(--sunrise); }
strong { font-weight: 700; }
code { font-size: .92em; background: var(--surface); padding: 0 .3em; border-radius: 3px; }
a { color: inherit; }
table { width: 100%; border-collapse: collapse; break-inside: avoid; font-size: calc(var(--fs) * .95); }
th, td { text-align: left; vertical-align: top; padding: 1mm 1.4mm; border-bottom: 1px solid var(--border); }
th { background: var(--surface); font-weight: 700; }
td:first-child { font-weight: 700; width: 30%; }
.shots { margin-top: 3mm; border-top: 1px dashed var(--border); padding-top: 2.4mm; }
.shots h2 { margin-top: 0; }
.grid { display: grid; grid-template-columns: repeat(${Math.max(shots.length, 1)}, 1fr); gap: 2.6mm; }
figure { break-inside: avoid; }
figure img, .ph { width: 100%; aspect-ratio: 9 / 16; object-fit: cover; object-position: top; border-radius: 2.4mm; border: 1px solid var(--border); display: block; background: #fff; }
.ph { display: grid; place-items: center; text-align: center; border: 1.5px dashed var(--sunrise); color: var(--muted); font-size: calc(var(--fs) * .85); background: repeating-linear-gradient(135deg, #fff, #fff 6px, #fff4ea 6px, #fff4ea 12px); }
figcaption { font-size: calc(var(--fs) * .82); color: var(--muted); margin-top: 1mm; line-height: 1.4; }
footer { margin-top: 2mm; font-size: calc(var(--fs) * .8); color: var(--muted); display: flex; justify-content: space-between; }
</style></head><body>
<header><h1>${title}</h1>${logo}</header>
<div class="cols">${bodyHtml}</div>
<section class="shots"><h2>畫面</h2><div class="grid">${shotHtml}</div></section>
<footer><span>阿辰為化名；所有示範資料經本人同意並去識別化。</span><span>wannalive.yijiun.com</span></footer>
</body></html>`;

// 第一段（導言）抽出來放在雙欄之前
const finalHtml = html.replace(/<div class="cols"><p>([\s\S]*?)<\/p>/, '<p class="lead">$1</p><div class="cols">');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 794, height: A4_HEIGHT_PX } });
// 寫成檔案再開，file:// 截圖才載得進來
const tmp = join(here, 'pitch', 'dist', 'boundary.html');
await mkdir(dirname(tmp), { recursive: true });
await writeFile(tmp, finalHtml);
await page.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);

let fs = 10;
while (fs >= 7) {
  const h = await page.evaluate((v) => { document.documentElement.style.setProperty('--fs', v + 'px'); return document.body.scrollHeight; }, fs);
  if (h <= A4_HEIGHT_PX) break;
  fs -= 0.25;
}
if (fs < 7) throw new Error('內容太多，一頁 A4 放不下。請刪減 system-boundary.md。');
console.log(`字級 ${fs}px，截圖 ${present}/${shots.length}`);

const out = join(here, 'WannaLive-System-Boundary.pdf');
const pdf = await page.pdf({ format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
await writeFile(out, pdf);
if (process.argv.includes('--png')) await page.screenshot({ path: join(here, 'pitch', 'dist', 'boundary.png'), fullPage: true });
await browser.close();
const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
console.log(`✓ ${out}（${pages} 頁）`);
if (pages !== 1) throw new Error(`預期 1 頁，實際 ${pages} 頁`);
