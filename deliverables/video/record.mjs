// WannaLive 示範影片錄製腳本：每個鏡頭各開一個錄影 context，錄正式站的真實畫面。
// 用法：PW=<playwright 模組路徑> OUT=<輸出資料夾> DUR=<durations.txt> node record.mjs [鏡頭編號...]
// 輸出：OUT/NN.webm 與 OUT/segments.json（每段要裁掉的開頭秒數與長度）。
import fs from 'node:fs';
import path from 'node:path';

const { chromium } = await import(process.env.PW || 'playwright');
const B = process.env.BASE || 'https://wannalive.yijiun.com';
const OUT = process.env.OUT || './out';
const DUR = Object.fromEntries(fs.readFileSync(process.env.DUR, 'utf8').trim().split('\n').map((l) => l.split(/\s+/)).map(([k, v]) => [Number(k), Number(v)]));
const only = process.argv.slice(2).map(Number);
fs.mkdirSync(OUT, { recursive: true });
const segFile = path.join(OUT, 'segments.json');
const segs = fs.existsSync(segFile) ? JSON.parse(fs.readFileSync(segFile, 'utf8')) : {};

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });

{ const c = await browser.newContext(); const r = await c.request.post(B + '/api/demo/reset'); console.log('reset', r.status()); await c.close(); }

const CURSOR = `
addEventListener('DOMContentLoaded', () => {
  const d = document.createElement('div');
  d.id = '__cursor';
  d.style.cssText = 'position:fixed;left:-50px;top:-50px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(232,93,63,.55);border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;transition:transform .12s';
  document.documentElement.appendChild(d);
  addEventListener('mousemove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
  addEventListener('mousedown', () => { d.style.transform = 'scale(.7)'; }, true);
  addEventListener('mouseup', () => { d.style.transform = ''; }, true);
});`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(n, { role, url, light = true }, actions) {
  if (only.length && !only.includes(n)) return;
  const target = (DUR[n] + 2.5) * 1000;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const dir = path.join(OUT, `raw-${n}`);
    fs.rmSync(dir, { recursive: true, force: true });
    const ctx = await browser.newContext({
      viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, colorScheme: 'light', locale: 'zh-TW',
      recordVideo: { dir, size: { width: 1600, height: 900 } },
    });
    await ctx.addInitScript(CURSOR);
    await ctx.addInitScript(() => { try { localStorage.setItem('wl-theme', 'light'); localStorage.setItem('wl-lang', 'zh-TW'); } catch {} });
    const t0 = Date.now();
    const page = await ctx.newPage();
    if (role) {
      const r = await page.request.post(B + '/api/demo/login', { data: { role } });
      if (!r.ok()) throw new Error('demo login ' + r.status());
      await page.addInitScript((ro) => { try { localStorage.setItem('wl-demo-role', ro); } catch {} }, role);
    }
    await page.goto(B + url, { waitUntil: 'networkidle' });
    await sleep(1800); // 入場動畫跑完
    await page.mouse.move(800, 450);
    const ready = Date.now();
    let ok = true;
    try { ok = (await actions(page)) !== false; } catch (e) { console.error(`shot ${n} attempt ${attempt}:`, e.message); ok = false; }
    if (ok) { const left = target - (Date.now() - ready); if (left > 0) await sleep(left); }
    const end = Date.now();
    const video = page.video();
    await ctx.close();
    if (!ok) { console.log(`shot ${n} failed attempt ${attempt}`); continue; }
    const src = await video.path();
    const dst = path.join(OUT, `${String(n).padStart(2, '0')}.webm`);
    fs.renameSync(src, dst);
    segs[n] = { file: dst, trim: (ready - t0) / 1000 + 0.15, len: (end - ready) / 1000 - 0.2 };
    fs.writeFileSync(segFile, JSON.stringify(segs, null, 2));
    console.log(`shot ${n} ok`, segs[n]);
    return;
  }
  throw new Error(`shot ${n} failed 3 times`);
}

// ---- 動作小工具 ----
async function glide(page, loc, { hold = 900, click = false } = {}) {
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const b = await loc.boundingBox();
  if (!b) return;
  await page.mouse.move(b.x + Math.min(b.width / 2, 160), b.y + b.height / 2, { steps: 35 });
  await sleep(hold);
  if (click) { await page.mouse.down(); await sleep(90); await page.mouse.up(); await sleep(500); }
}
async function scrollTo(page, y, ms = 1800) {
  await page.evaluate(({ y, ms }) => new Promise((res) => {
    const from = scrollY, dist = y - from, t0 = performance.now();
    const step = (t) => { const p = Math.min(1, (t - t0) / ms); const e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; scrollTo(0, from + dist * e); p < 1 ? requestAnimationFrame(step) : res(); };
    requestAnimationFrame(step);
  }), { y, ms });
}
async function scrollToEl(page, loc, offset = 160, ms = 1800) {
  const y = await loc.evaluate((el, off) => el.getBoundingClientRect().top + scrollY - off, offset);
  await scrollTo(page, Math.max(0, y), ms);
}
const maxY = (page) => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

// ---- 15 個鏡頭 ----
await shot(1, { url: '/' }, async (p) => {
  await p.mouse.move(700, 380, { steps: 30 });
  await sleep(3500);
  await scrollTo(p, 700, 3500); await sleep(2200);
  await scrollTo(p, 1400, 3500); await sleep(1500);
});

await shot(2, { url: '/app/' }, async (p) => {
  await sleep(1200);
  const card = p.locator('button.wl-role-card').filter({ hasText: '家屬' }).first();
  await glide(p, p.locator('button.wl-role-card').first(), { hold: 600 });
  await glide(p, card, { hold: 1800, click: true });
  await p.locator('.wl-shell').waitFor({ timeout: 20000 });
  await sleep(2500);
});

await shot(3, { role: 'family', url: '/app/#/today' }, async (p) => {
  await sleep(1200);
  await glide(p, p.getByRole('button', { name: /Sandimmun/ }).first(), { hold: 1500 });
  await glide(p, p.getByRole('button', { name: /Iclusig/ }).first(), { hold: 1200 });
  await scrollTo(p, 650, 2200); await sleep(1800);
  await p.mouse.move(900, 500, { steps: 30 }); await sleep(1200);
  await scrollTo(p, Math.min(1300, await maxY(p)), 2200); await sleep(2000);
});

await shot(4, { role: 'family', url: '/app/#/journey' }, async (p) => {
  await sleep(1500);
  const tx = p.getByRole('button', { name: /半相合幹細胞移植/ }).first();
  await scrollToEl(p, p.getByRole('button', { name: /第一次全身過敏/ }).first(), 300, 3000); await sleep(800);
  await scrollToEl(p, tx, 300, 3000);
  await glide(p, tx, { hold: 1500 });
  const up = p.getByRole('button', { name: /血球回升/ }).first();
  await glide(p, up, { hold: 2000 });
  await glide(p, p.getByRole('button', { name: /移植後出院/ }).first(), { hold: 1800 });
});

await shot(5, { role: 'family', url: '/app/#/allergy' }, async (p) => {
  await sleep(4500); // 讓時序圖動畫播完
  await p.mouse.move(600, 450, { steps: 30 }); await sleep(1200);
  await p.mouse.move(1100, 450, { steps: 40 }); await sleep(2500);
  await scrollTo(p, 420, 2200); await sleep(3000);
});

await shot(6, { role: 'family', url: '/app/#/allergy' }, async (p) => {
  await sleep(800);
  const btn = p.getByRole('button', { name: '產生給醫師的一頁摘要' });
  await glide(p, btn, { hold: 1200, click: true });
  await p.getByText('過敏與不良反應摘要').first().waitFor({ timeout: 20000 });
  await sleep(2500);
  await p.mouse.wheel(0, 200); await sleep(1500); await p.mouse.wheel(0, 200); await sleep(1800);
});

await shot(7, { role: 'family', url: '/app/#/nutrition' }, async (p) => {
  await sleep(1000);
  const sw = p.locator('button[role=switch]').first();
  await glide(p, sw, { hold: 1200, click: true });
  await sleep(2200);
  await scrollTo(p, 600, 2500); await sleep(2500);
  await scrollTo(p, Math.min(1300, await maxY(p)), 2500); await sleep(2500);
});

await shot(8, { role: 'family', url: '/app/#/meds' }, async (p) => {
  await sleep(1000);
  const sand = p.getByRole('button', { name: /^Sandimmun Neoral 09:00/ }).first();
  await glide(p, sand, { hold: 1500 });
  const forgot = sand.locator('xpath=ancestor::*[.//button[contains(., "我忘了吃")]][1]').getByRole('button', { name: '我忘了吃' }).first();
  await glide(p, forgot, { hold: 1000, click: true });
  await sleep(2500);
  // 小幫手若問「幾點想起來」之類，畫面停留讓評審看
  await p.mouse.wheel(0, 250); await sleep(3000);
});

let chatOk = false;
await shot(9, { role: 'family', url: '/app/#/ai' }, async (p) => {
  const box = p.locator('#chat-in');
  const ask = async (q) => {
    await glide(p, box, { hold: 500, click: true });
    await box.pressSequentially(q, { delay: 140 });
    await sleep(600);
    await p.keyboard.press('Enter');
    await sleep(1500);
    await p.locator('.wl-chat-log[aria-busy="false"]').waitFor({ timeout: 90000 });
    const last = p.locator('.wl-msg.assistant').last();
    const txt = await last.innerText();
    const bad = (await last.getAttribute('data-error')) === 'true' || /離線|offline/i.test(await last.locator('..').innerText().catch(() => ''));
    console.log('AI reply:', txt.slice(0, 160).replace(/\n/g, ' '));
    return !bad && txt.trim().length > 10;
  };
  if (!(await ask('今天可以吃柚子嗎？'))) return false;
  await sleep(3000);
  if (!(await ask('小盧從下午開始發燒，有點喘'))) return false;
  const last = await p.locator('.wl-msg.assistant').last().innerText();
  if (!/就醫|急診|病房|醫院/.test(last.split(/[。\n]/).slice(0, 2).join(''))) { console.log('first line not urgent'); return false; }
  await sleep(4500);
  chatOk = true;
});

await shot(10, { role: 'case_manager', url: '/app/#/ai/brief' }, async (p) => {
  await sleep(1500);
  await glide(p, p.locator('.wl-briefing'), { hold: 1500 });
  const send = p.getByRole('button', { name: /確認後送出/ });
  await send.waitFor({ timeout: 120000 });
  await sleep(1000);
  await scrollToEl(p, p.locator('.wl-draft'), 250, 2000);
  await glide(p, p.locator('#draft-in'), { hold: 1500 });
  await glide(p, send, { hold: 3000 });
});

await shot(11, { role: 'patient', url: '/app/#/circle' }, async (p) => {
  await sleep(1000);
  const friend = p.getByRole('button', { name: /大學同學/ }).first();
  await glide(p, friend, { hold: 1000, click: true });
  await sleep(1200);
  await scrollToEl(p, friend, 200, 1500);
  const sw = p.locator('.wl-scopes [role=switch], .wl-scopes input[type=checkbox], .wl-scopes button').filter({ visible: true });
  const n = Math.min(await sw.count(), 8);
  for (let i = 0; i < n; i++) await glide(p, sw.nth(i), { hold: 450 });
  await sleep(2500);
});

await shot(12, { role: 'family', url: '/app/#/wall' }, async (p) => {
  await sleep(1000);
  await glide(p, p.getByRole('button', { name: '在某個時刻' }), { hold: 800, click: true });
  await sleep(1800);
  const post = p.locator('.wl-post-sched').filter({ hasText: /\S/ }).first();
  const card = p.getByText('明天回診，媽媽陪你去').first();
  const tgt = (await card.count()) ? card : post;
  await scrollToEl(p, tgt, 350, 2500);
  await glide(p, tgt, { hold: 2500 });
  await glide(p, post, { hold: 2500 });
});

await shot(13, { role: 'family', url: '/app/#/finance' }, async (p) => {
  await sleep(1000);
  await glide(p, p.getByRole('button', { name: '180 天' }), { hold: 800, click: true });
  await sleep(1500);
  await scrollTo(p, 700, 2500); await sleep(2500);
});

await shot(14, { role: 'family', url: '/app/#/today' }, async (p) => {
  await sleep(600);
  const theme = p.locator('.wl-rail-foot button[aria-label*="主題"]');
  for (let i = 0; i < 3; i++) {
    if ((await p.evaluate(() => document.documentElement.dataset.theme)) === 'dark') break;
    await glide(p, theme, { hold: 400, click: true });
  }
  await sleep(1800);
  await glide(p, p.locator('.wl-rail-foot button').first(), { hold: 500, click: true });
  await p.mouse.move(800, 400, { steps: 30 });
  await sleep(2000);
});

await shot(15, { url: '/' }, async (p) => {
  await p.mouse.move(800, 300, { steps: 30 });
  await sleep(2500);
});

await browser.close();
console.log('chatOk', chatOk);
