import type { KeyboardEvent } from 'react';

const NEXT = new Set(['ArrowRight', 'ArrowDown']);
const PREV = new Set(['ArrowLeft', 'ArrowUp']);

/**
 * 自訂樣式的單選群組（role="radiogroup" 裡的 role="radio" 按鈕）的鍵盤操作：
 * 方向鍵移到下一個或上一個選項並選取，到頭會繞回；Home、End 跳到第一個、最後一個。
 * 這是 WAI-ARIA 單選群組的標準行為，原生 <input type="radio"> 本來就有。
 */
export function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const radios = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])'));
  if (radios.length === 0) return;
  const at = radios.indexOf(document.activeElement as HTMLElement);
  let to: number;
  if (NEXT.has(e.key)) to = at < 0 ? 0 : (at + 1) % radios.length;
  else if (PREV.has(e.key)) to = at < 0 ? radios.length - 1 : (at - 1 + radios.length) % radios.length;
  else if (e.key === 'Home') to = 0;
  else if (e.key === 'End') to = radios.length - 1;
  else return;
  e.preventDefault();
  radios[to].focus();
  radios[to].click();
}
