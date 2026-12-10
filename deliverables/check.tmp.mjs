// 量測各標題的實際斷行，列出「行尾不是標點」的中文斷行（可能斷在詞中）。
import { chromium } from 'playwright';
const base = process.argv[2] || 'https://wannalive.yijiun.com';
const pages = ['/', '/docs/', '/docs/user/quick-start/', '/app/'];
const widths = [360, 390, 768, 1024, 1280, 1440, 1920];
const SEL = 'h1, h2, h3, .hero .tagline, .lead, .sub, .kicker, .eyebrow, [data-page-title]';
const b = await chromium.launch();
const bad = new Map();
for (const w of widths) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } });
  for (const u of pages) {
    await p.goto(base + u, { waitUntil: 'networkidle' });
    await p.waitForTimeout(3200);
    const res = await p.evaluate((SEL) => {
      const out = [];
      for (const el of document.querySelectorAll(SEL)) {
        if (!el.offsetParent || !/[一-鿿]/.test(el.textContent)) continue;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const chars = [];
        let n; while ((n = walker.nextNode())) for (let i = 0; i < n.data.length; i++) {
          const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
          const rect = r.getClientRects()[0]; if (rect) chars.push([n.data[i], Math.round(rect.top)]);
        }
        const lines = []; let cur = '', top = null;
        for (const [c, t] of chars) { if (top !== null && Math.abs(t - top) > 6) { lines.push(cur); cur = ''; } cur += c; top = t; }
        if (cur) lines.push(cur);
        const trimmed = lines.map(l => l.trim()).filter(Boolean);
        if (trimmed.length < 2) continue;
        const issues = trimmed.slice(0, -1).filter(l => !/[，。、；：！？」）,.;:!?\)]$/.test(l) && /[一-鿿]$/.test(l));
        const orphan = trimmed.at(-1).replace(/[。，！？]/g, '').length <= 2;
        if (issues.length || orphan) out.push(el.tagName + ' | ' + trimmed.join(' ⏎ '));
      }
      return out;
    }, SEL);
    for (const r of res) { const k = u + ' ' + r; bad.set(k, (bad.get(k) || []).concat(w)); }
  }
  await p.close();
}
await b.close();
for (const [k, ws] of bad) console.log(`[${ws.join(',')}] ${k}`);
console.log('total', bad.size);
