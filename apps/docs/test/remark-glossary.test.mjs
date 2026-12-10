import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import remarkGlossary, { buildMatcher, localeFromPath, DEFAULT_GLOSSARY_PATH } from '../src/plugins/remark-glossary.mjs';
import remarkMermaid from '../src/plugins/remark-mermaid.mjs';

const glossary = [
  { id: 'chemo', term_zh: '化療', term_en: 'chemotherapy', aliases: ['chemo'], explanation_zh: '用藥物治療癌症。', explanation_en: 'Cancer medicine.' },
  { id: 'consolidation', term_zh: '鞏固化療', term_en: 'consolidation chemotherapy', aliases: [], explanation_zh: '緩解後的化療。', explanation_en: 'After remission.' },
  { id: 'tki', term_zh: '標靶藥', term_en: 'targeted therapy', aliases: ['TKI', '標靶藥物'], explanation_zh: '瞄準癌細胞的藥。', explanation_en: 'Aimed at cancer cells.' },
  { id: 'd1', term_zh: 'D1', term_en: 'D1', aliases: [], explanation_zh: '資料庫 <SQLite>。', explanation_en: 'A database.' },
];

async function render(md, { locale, path } = {}) {
  const file = await unified()
    .use(remarkParse)
    .use(remarkMermaid)
    .use(remarkGlossary, { glossary, locale })
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeStringify, { allowDangerousHtml: true })
    .process({ value: md, path: path ?? '/x/src/content/docs/user/page.md' });
  return String(file);
}

const count = (html, needle) => html.split(needle).length - 1;

describe('remark-glossary', () => {
  it('wraps the first occurrence of a term in an accessible tooltip', async () => {
    const html = await render('小盧吃標靶藥。之後還是吃標靶藥。');
    expect(count(html, 'class="wl-term"')).toBe(1);
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-describedby="wl-term-tki"');
    expect(html).toContain('role="tooltip" id="wl-term-tki">瞄準癌細胞的藥。</span>');
    expect(html).toContain('之後還是吃標靶藥。');
  });

  it('prefers the longest match', async () => {
    const html = await render('先做鞏固化療。');
    expect(html).toContain('data-term="consolidation"');
    expect(html).not.toContain('data-term="chemo"');
  });

  it('marks an alias once per entry, sharing the entry with its main term', async () => {
    const html = await render('TKI 也叫標靶藥。');
    expect(count(html, 'data-term="tki"')).toBe(1);
    expect(html).toMatch(/<span class="wl-term"[^>]*>TKI</);
  });

  it('skips headings, links, inline code and code blocks', async () => {
    const md = ['# 化療', '', '[化療](/x/) 和 `化療`', '', '```', '化療', '```', '', '正文的化療。'].join('\n');
    const html = await render(md);
    expect(count(html, 'class="wl-term"')).toBe(1);
    expect(html).toMatch(/正文的<span class="wl-term"/);
    expect(html).toContain('<h1>化療</h1>');
    expect(html).toContain('<code>化療</code>');
  });

  it('matches ASCII terms on word boundaries only', async () => {
    const html = await render('D10 is not D1.', { locale: 'en' });
    expect(count(html, 'class="wl-term"')).toBe(1);
    expect(html).toContain('D10 is not <span class="wl-term"');
  });

  it('uses the English explanation on English pages, detected from the path', async () => {
    const html = await render('We use chemotherapy here.', { path: '/x/src/content/docs/en/user/page.md' });
    expect(html).toContain('>Cancer medicine.</span>');
  });

  it('does not match Chinese aliases on English pages', () => {
    const m = buildMatcher(glossary, 'en');
    expect(m.bySurface.has('標靶藥物')).toBe(false);
    expect(m.bySurface.has('TKI')).toBe(true);
  });

  it('escapes HTML in explanations', async () => {
    const html = await render('資料在 D1。');
    expect(html).toContain('資料庫 &lt;SQLite&gt;。');
  });

  it('leaves .mdx files untouched', async () => {
    const html = await render('化療', { path: '/x/src/content/docs/index.mdx' });
    expect(html).not.toContain('wl-term');
  });

  it('detects locale from the content path', () => {
    expect(localeFromPath('/a/src/content/docs/en/tech/x.md')).toBe('en');
    expect(localeFromPath('/a/src/content/docs/tech/x.md')).toBe('zh');
  });
});

describe('remark-mermaid', () => {
  it('turns mermaid fences into escaped <pre class="mermaid">', async () => {
    const html = await render('```mermaid\nflowchart LR\n  A --> B\n```');
    expect(html).toContain('<pre class="mermaid">flowchart LR\n  A --&gt; B</pre>');
  });
});

describe('docs/glossary.json', () => {
  const real = JSON.parse(readFileSync(DEFAULT_GLOSSARY_PATH, 'utf8'));

  it('has every required field and unique ids', () => {
    const ids = new Set();
    for (const e of real) {
      for (const k of ['id', 'term_zh', 'term_en', 'explanation_zh', 'explanation_en']) {
        expect(typeof e[k], `${e.id}.${k}`).toBe('string');
        expect(e[k].length, `${e.id}.${k}`).toBeGreaterThan(0);
      }
      expect(Array.isArray(e.aliases), `${e.id}.aliases`).toBe(true);
      expect(ids.has(e.id), `duplicate ${e.id}`).toBe(false);
      ids.add(e.id);
    }
  });

  it('covers the required terms', () => {
    const surfaces = new Set(real.flatMap((e) => [e.term_zh, e.term_en, ...e.aliases]));
    for (const t of ['個案管理師', '照護圈', 'Ph+ ALL', '急性淋巴性白血病', '標靶藥', 'TKI', '化療', '誘導化療', '鞏固化療', '造血幹細胞移植', '半相合移植', '植入', '白血球', '嗜中性白血球', '血紅素', '血小板', '白血球生長激素', 'G-CSF', '蕁麻疹', '抗排斥藥', '低菌飲食', '部分負擔', '期初需備金額', '保留餘額', '去識別化', 'Workers AI', 'BYOK', 'SSE', 'D1', 'R2']) {
      expect(surfaces.has(t), t).toBe(true);
    }
  });
});
