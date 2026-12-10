// remark-mermaid：把 ```mermaid 程式碼區塊換成 <pre class="mermaid">，交給瀏覽器端的
// src/scripts/mermaid.ts 繪製。建置時不需要瀏覽器；JavaScript 關閉時，讀者仍看得到原始碼，
// 文件也一律在圖下附文字版。
import { escapeHtml } from './remark-glossary.mjs';

export default function remarkMermaid() {
  return (tree) => {
    const visit = (node) => {
      if (!Array.isArray(node.children)) return;
      node.children = node.children.map((child) => {
        if (child.type === 'code' && child.lang === 'mermaid') {
          return {
            type: 'html',
            value: `<div class="wl-mermaid not-content"><pre class="mermaid">${escapeHtml(child.value)}</pre></div>`,
          };
        }
        visit(child);
        return child;
      });
    };
    visit(tree);
  };
}
