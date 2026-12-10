// 瀏覽器端繪製 Mermaid。只有頁面上有圖時才載入 mermaid（動態 import，獨立 chunk）。
// 顏色取自品牌 token（--wl-*），主題切換時重畫。

const SELECTOR = 'pre.mermaid';

function brandVars() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    darkMode: document.documentElement.dataset.theme === 'dark',
    background: v('--wl-bg'),
    fontFamily: v('--wl-font-sans'),
    primaryColor: v('--wl-surface'),
    primaryTextColor: v('--wl-text'),
    primaryBorderColor: v('--wl-sunrise'),
    secondaryColor: v('--wl-bg-elevated'),
    tertiaryColor: v('--wl-bg'),
    lineColor: v('--wl-text-muted'),
    textColor: v('--wl-text'),
    mainBkg: v('--wl-surface'),
    nodeBorder: v('--wl-sunrise'),
    clusterBkg: v('--wl-bg-elevated'),
    clusterBorder: v('--wl-border'),
    edgeLabelBackground: v('--wl-bg'),
    actorBkg: v('--wl-surface'),
    actorBorder: v('--wl-sunrise'),
    actorTextColor: v('--wl-text'),
    signalColor: v('--wl-text'),
    signalTextColor: v('--wl-text'),
    noteBkgColor: v('--wl-bg-elevated'),
    noteTextColor: v('--wl-text'),
    noteBorderColor: v('--wl-gold'),
  };
}

export function initMermaid() {
  const blocks = Array.from(document.querySelectorAll<HTMLElement>(SELECTOR));
  if (blocks.length === 0) return;
  // 保存原始碼，主題切換時才能重畫。
  for (const el of blocks) el.dataset.source ??= el.textContent ?? '';

  let running = false;
  const render = async () => {
    if (running) return;
    running = true;
    try {
      const { default: mermaid } = await import('mermaid');
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'base', themeVariables: brandVars() });
      for (const el of blocks) {
        el.removeAttribute('data-processed');
        el.textContent = el.dataset.source ?? '';
      }
      await mermaid.run({ nodes: blocks, suppressErrors: true });
    } finally {
      running = false;
    }
  };

  render();
  new MutationObserver(render).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
}
