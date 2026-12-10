// remark-glossary：建置時把名詞表（docs/glossary.json）裡的詞自動包成可聚焦的提示框。
//
// 規則
// - 依頁面語系比對：繁中頁比對 term_zh + aliases，英文頁比對 term_en + aliases。
// - 每個詞條每頁只標第一次出現。
// - 不碰標題、連結、程式碼、行內程式碼、原生 HTML 與 MDX 節點。
// - 長詞優先（「鞏固化療」先於「化療」）；純英數詞以字界比對（「D1」不會吃掉「D10」）。
// - .mdx 檔略過（MDX 不接受 raw HTML 節點）。
//
// 產出的 HTML（CSS 在 src/styles/brand.css）：
//   <span class="wl-term" tabindex="0" data-term="id" aria-describedby="wl-term-id">
//     詞<span class="wl-term__tip" role="tooltip" id="wl-term-id">白話解釋</span>
//   </span>
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_GLOSSARY_PATH = resolve(here, '../../../../docs/glossary.json');

const SKIP = new Set([
  'heading',
  'link',
  'linkReference',
  'definition',
  'code',
  'inlineCode',
  'html',
  'image',
  'imageReference',
  'footnoteDefinition',
  'mdxJsxFlowElement',
  'mdxJsxTextElement',
  'mdxFlowExpression',
  'mdxTextExpression',
  'yaml',
  'toml',
]);

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isAsciiWord = (s) => /^[\x20-\x7E]+$/.test(s);
const hasCjk = (s) => /[㐀-鿿豈-﫿]/.test(s);

/** 依路徑判斷語系：content/docs/en/** 為英文，其餘為繁中。 */
export function localeFromPath(path = '') {
  return /[\\/]content[\\/]docs[\\/]en[\\/]/.test(path) ? 'en' : 'zh';
}

/** 建立某語系的比對器：surface -> entry，以及一個長詞優先的 RegExp。 */
export function buildMatcher(glossary, locale) {
  const bySurface = new Map();
  for (const entry of glossary) {
    const primary = locale === 'en' ? entry.term_en : entry.term_zh;
    const surfaces = [primary, ...(entry.aliases ?? [])].filter(Boolean);
    for (const s of surfaces) {
      // 英文頁不比對中文別名；中文頁照樣比對英文縮寫（例如 TKI、G-CSF）。
      if (locale === 'en' && hasCjk(s)) continue;
      if (!bySurface.has(s)) bySurface.set(s, entry);
    }
  }
  const surfaces = [...bySurface.keys()].sort((a, b) => b.length - a.length);
  if (surfaces.length === 0) return null;
  const parts = surfaces.map((s) => {
    const body = escapeRegExp(s);
    return isAsciiWord(s) ? `(?<![A-Za-z0-9_-])${body}(?![A-Za-z0-9_])` : body;
  });
  return { bySurface, regex: new RegExp(parts.join('|'), 'g') };
}

function renderTerm(text, entry, locale) {
  const tipId = `wl-term-${entry.id}`;
  const explanation = locale === 'en' ? entry.explanation_en : entry.explanation_zh;
  return (
    `<span class="wl-term" tabindex="0" data-term="${escapeHtml(entry.id)}" aria-describedby="${tipId}">` +
    `${escapeHtml(text)}` +
    `<span class="wl-term__tip" role="tooltip" id="${tipId}">${escapeHtml(explanation)}</span>` +
    `</span>`
  );
}

/** 把單一 text 節點切成 text / html 節點陣列；沒有命中時回傳 null。 */
function splitText(value, matcher, seen, locale) {
  const out = [];
  let last = 0;
  matcher.regex.lastIndex = 0;
  for (let m = matcher.regex.exec(value); m; m = matcher.regex.exec(value)) {
    const entry = matcher.bySurface.get(m[0]);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    if (m.index > last) out.push({ type: 'text', value: value.slice(last, m.index) });
    out.push({ type: 'html', value: renderTerm(m[0], entry, locale) });
    last = m.index + m[0].length;
  }
  if (out.length === 0) return null;
  if (last < value.length) out.push({ type: 'text', value: value.slice(last) });
  return out;
}

function walk(node, ctx) {
  if (!node || SKIP.has(node.type) || !Array.isArray(node.children)) return;
  const next = [];
  for (const child of node.children) {
    if (child.type === 'text') {
      const parts = splitText(child.value, ctx.matcher, ctx.seen, ctx.locale);
      if (parts) next.push(...parts);
      else next.push(child);
    } else {
      walk(child, ctx);
      next.push(child);
    }
  }
  node.children = next;
}

let cachedGlossary = null;
function loadGlossary(path) {
  if (!cachedGlossary) cachedGlossary = JSON.parse(readFileSync(path, 'utf8'));
  return cachedGlossary;
}

/**
 * @param {{ glossary?: Array<object>, glossaryPath?: string, locale?: 'zh'|'en' }} [options]
 */
export default function remarkGlossary(options = {}) {
  const glossary = options.glossary ?? loadGlossary(options.glossaryPath ?? DEFAULT_GLOSSARY_PATH);
  const matchers = { zh: buildMatcher(glossary, 'zh'), en: buildMatcher(glossary, 'en') };

  return (tree, file) => {
    const path = file?.path ?? file?.history?.[0] ?? '';
    if (path.endsWith('.mdx')) return;
    const locale = options.locale ?? localeFromPath(path);
    const matcher = matchers[locale];
    if (!matcher) return;
    walk(tree, { matcher, locale, seen: new Set() });
  };
}
