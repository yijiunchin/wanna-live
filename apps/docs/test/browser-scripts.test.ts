// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), run: vi.fn(async () => {}) }));
vi.mock('mermaid', () => ({ default: mermaid }));
vi.mock('astro:content', () => ({ defineCollection: (c: unknown) => ({ collection: c }) }));
vi.mock('@astrojs/starlight/loaders', () => ({ docsLoader: () => 'docs-loader' }));
vi.mock('@astrojs/starlight/schema', () => ({ docsSchema: () => 'docs-schema' }));

// 記下每個 MutationObserver，測試結束時斷開，避免前一個測試的觀察者繼續觸發重畫
const observers: MutationObserver[] = [];
const RealObserver = globalThis.MutationObserver;
vi.stubGlobal(
  'MutationObserver',
  class extends RealObserver {
    constructor(cb: MutationCallback) {
      super(cb);
      observers.push(this);
    }
  },
);

function diagram(source: string) {
  const pre = document.createElement('pre');
  pre.className = 'mermaid';
  pre.textContent = source; // 不用 innerHTML：happy-dom 會把 --> 當成註解結尾
  document.body.append(pre);
  return pre;
}

afterEach(() => {
  for (const o of observers.splice(0)) o.disconnect();
  document.body.innerHTML = '';
  delete document.documentElement.dataset.theme;
  mermaid.initialize.mockClear();
  mermaid.run.mockClear();
});

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('initMermaid', () => {
  it('does nothing when the page has no diagrams', async () => {
    const { initMermaid } = await import('../src/scripts/mermaid');
    initMermaid();
    await tick();
    expect(mermaid.run).not.toHaveBeenCalled();
  });

  it('renders diagrams with brand colours and redraws on theme change', async () => {
    document.documentElement.style.setProperty('--wl-sunrise', '#f26b3a');
    diagram('flowchart LR\nA-->B');
    const { initMermaid } = await import('../src/scripts/mermaid');
    initMermaid();
    await tick();
    expect(mermaid.initialize).toHaveBeenCalledTimes(1);
    const opts = mermaid.initialize.mock.calls[0][0];
    expect(opts).toMatchObject({ startOnLoad: false, securityLevel: 'strict', theme: 'base' });
    expect(opts.themeVariables.primaryBorderColor).toBe('#f26b3a');
    expect(opts.themeVariables.darkMode).toBe(false);
    const pre = document.querySelector('pre') as HTMLElement;
    expect(pre.dataset.source).toBe('flowchart LR\nA-->B');

    // 模擬 mermaid 把原始碼換成 SVG，切主題後要還原原始碼再重畫
    pre.innerHTML = '<svg></svg>';
    pre.setAttribute('data-processed', 'true');
    document.documentElement.dataset.theme = 'dark';
    await tick();
    await tick();
    expect(mermaid.run).toHaveBeenCalledTimes(2);
    expect(mermaid.initialize.mock.calls[1][0].themeVariables.darkMode).toBe(true);
    expect(pre.textContent).toBe('flowchart LR\nA-->B');
    expect(pre.hasAttribute('data-processed')).toBe(false);
  });

  it('skips a redraw while one is still running', async () => {
    let finish: () => void = () => {};
    mermaid.run.mockImplementationOnce(() => new Promise<void>((r) => (finish = r)));
    diagram('A');
    const { initMermaid } = await import('../src/scripts/mermaid');
    initMermaid();
    await tick();
    document.documentElement.dataset.theme = 'dark';
    await tick();
    expect(mermaid.run).toHaveBeenCalledTimes(1);
    finish();
    await tick();
  });
});

describe('initTerms', () => {
  it('dismisses a focused or hovered term with Escape and restores it afterwards', async () => {
    const { initTerms } = await import('../src/scripts/terms');
    document.body.innerHTML = '<button class="wl-term" id="t">D1</button><button class="wl-term" id="u">R2</button><p id="p">x</p>';
    initTerms();
    const term = document.getElementById('t') as HTMLElement;
    term.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(term.classList.contains('wl-term--dismissed')).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(term.classList.contains('wl-term--dismissed')).toBe(true);
    term.blur();
    expect(term.classList.contains('wl-term--dismissed')).toBe(false);

    const other = document.getElementById('u') as HTMLElement;
    other.classList.add('wl-term--dismissed');
    other.dispatchEvent(new Event('pointerover', { bubbles: true }));
    expect(other.classList.contains('wl-term--dismissed')).toBe(true);
    document.getElementById('p')?.dispatchEvent(new Event('pointerover', { bubbles: true }));
    expect(other.classList.contains('wl-term--dismissed')).toBe(false);
  });
});

describe('content config', () => {
  it('registers the Starlight docs collection', async () => {
    const { collections } = await import('../src/content.config');
    expect(collections.docs).toEqual({ collection: { loader: 'docs-loader', schema: 'docs-schema' } });
  });
});
