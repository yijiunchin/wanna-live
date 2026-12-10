// 註冊後引導流程的端對端腳本（不在 CI 執行；會在目標站建立一個測試帳號）。
// 用法：
//   node apps/site/e2e/onboarding.e2e.mjs
//   BASE_URL=http://localhost:4321 PW=/path/to/playwright node apps/site/e2e/onboarding.e2e.mjs
// Playwright 預設從 deliverables/node_modules 載入（可用 PW 環境變數改成其他模組路徑）。
// 流程：以 e2e-<timestamp>@example.com 註冊病人帳號 → 選「維持治療與門診追蹤」、確診日 2025-08-27、
// 移植日 2026-03-11 → 「今天」出現「接下來可能會發生什麼」卡片 → 「歷程」出現移植至今的天數 → 設定頁帶出已存的階段。
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const pwPath = process.env.PW || require.resolve('playwright', { paths: [path.resolve(here, '../../../deliverables')] });
const { chromium } = require(pwPath);

const BASE = (process.env.BASE_URL || 'https://wannalive.yijiun.com').replace(/\/$/, '');
const email = `e2e-${Date.now()}@example.com`;
const password = `e2e-${Math.random().toString(36).slice(2)}-Pw1`;
const DIAG = '2025-08-27';
const TX = '2026-03-11';

const step = (msg) => console.log(`• ${msg}`);
const browser = await chromium.launch({ headless: process.env.HEADED ? false : true });
const ctx = await browser.newContext({ locale: 'zh-TW', viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem('wl-lang', 'zh-TW'); } catch {} });
const page = await ctx.newPage();
const apiErrors = [];
page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400) apiErrors.push(`${r.status()} ${r.request().method()} ${r.url()}`); });

let failed = false;
try {
  step(`開啟 ${BASE}/app/ 並註冊 ${email}`);
  await page.goto(`${BASE}/app/`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('radio', { name: '註冊' }).click();
  await page.locator('input[autocomplete="nickname"]').fill('E2E 測試');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  // 病人帳號註冊時會自動建立照護圈，「今天」與「歷程」才看得到內容。
  await page.locator('input[name="role"][value="patient"]').check({ force: true });
  const reg = page.waitForResponse((r) => r.url().endsWith('/api/auth/register') && r.request().method() === 'POST');
  await page.locator('form button.wl-btn-primary').click();
  const regRes = await reg;
  assert.equal(regRes.status(), 201, `註冊回應 ${regRes.status()}`);

  step('階段引導出現，選「維持治療與門診追蹤」並填日期');
  const stageRadio = page.locator('input[name="wl-stage"][value="maintenance"]');
  await stageRadio.waitFor({ state: 'attached', timeout: 15_000 });
  await page.getByText('維持治療與門診追蹤', { exact: true }).click();
  assert.equal(await stageRadio.isChecked(), true, '維持治療沒有被選取');
  const dates = page.locator('form input[type="date"]');
  await dates.nth(0).fill(DIAG);
  await dates.nth(1).fill(TX);
  const posts = [];
  page.on('request', (r) => { if (r.method() === 'POST' && /\/api\/circles\/[^/]+\/timeline$/.test(r.url())) posts.push(r.postDataJSON()); });
  await page.locator('form button.wl-btn-primary').click();

  step('回到「今天」，檢查「接下來可能會發生什麼」卡片');
  await page.waitForURL(/#\/today$/, { timeout: 15_000 });
  const nextCard = page.locator('#stage-next-h');
  await nextCard.waitFor({ timeout: 15_000 });
  assert.match(await nextCard.innerText(), /接下來可能會發生什麼/);
  console.log(`  時間軸 POST ${posts.length} 筆：${posts.map((p) => `${p.date}/${p.phase}`).join(', ')}`);
  assert.ok(posts.some((p) => p.date === TX && p.phase === 'transplant'), '沒有寫入移植 D0 事件');
  assert.ok(posts.some((p) => p.date === DIAG && p.phase === 'diagnosis'), '沒有寫入確診事件');

  step('「歷程」頁顯示移植至今天數');
  await page.goto(`${BASE}/app/#/journey`);
  const hero = page.locator('.wl-journey-hero');
  await hero.waitFor({ timeout: 15_000 });
  const heroText = await hero.innerText();
  assert.match(heroText, /從移植至今/);
  const expectDays = Math.floor((Date.now() - new Date(`${TX}T00:00:00`).getTime()) / 86_400_000);
  const badge = await page.locator('.wl-journey-badge').innerText();
  console.log(`  計數：${badge}（預期約 D+${expectDays}）`);
  assert.ok(Math.abs(Number(badge.replace(/\D/g, '')) - expectDays) <= 1, `天數不符：${badge}`);

  step('設定頁帶出已存的階段與日期');
  await page.goto(`${BASE}/app/#/settings`);
  const saved = page.locator('#stage-settings-h');
  await saved.waitFor({ timeout: 15_000 });
  assert.equal(await page.locator('input[name="wl-stage"][value="maintenance"]').isChecked(), true, '設定頁沒有帶出維持治療');
  const sDates = page.locator('form:has(input[name="wl-stage"]) input[type="date"]');
  assert.equal(await sDates.nth(0).inputValue(), DIAG);
  assert.equal(await sDates.nth(1).inputValue(), TX);

  console.log(`\nPASS 註冊後引導流程（${email}）`);
} catch (e) {
  failed = true;
  console.error(`\nFAIL ${e instanceof Error ? e.message : e}`);
  if (apiErrors.length) console.error('API 錯誤：\n  ' + apiErrors.join('\n  '));
  const shot = path.join(process.env.TMPDIR || '/tmp', `wl-onboarding-e2e-${Date.now()}.png`);
  await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
  console.error(`截圖：${shot}`);
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
