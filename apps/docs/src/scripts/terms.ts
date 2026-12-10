// 名詞提示框的鍵盤補強：提示框本身用 CSS（:hover、:focus）顯示，
// 這裡只處理 Esc 關閉（WCAG 1.4.13：可關閉、不必移動指標或焦點以外的方式）。
export function initTerms() {
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.classList.contains('wl-term')) {
      active.classList.add('wl-term--dismissed');
      active.addEventListener('blur', () => active.classList.remove('wl-term--dismissed'), { once: true });
    }
    document.querySelectorAll('.wl-term:hover').forEach((el) => el.classList.add('wl-term--dismissed'));
  });
  document.addEventListener('pointerover', (event) => {
    const target = event.target instanceof Element ? event.target.closest('.wl-term') : null;
    if (!target) document.querySelectorAll('.wl-term--dismissed:not(:focus)').forEach((el) => el.classList.remove('wl-term--dismissed'));
  });
}
