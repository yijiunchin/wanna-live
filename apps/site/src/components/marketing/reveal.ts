// 捲動進場與數字計數。減少動態時直接顯示最終狀態。
export function initReveal() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const els = Array.from(document.querySelectorAll<HTMLElement>('.reveal'));
  const counters = Array.from(document.querySelectorAll<HTMLElement>('[data-count-to]'));

  const runCounter = (el: HTMLElement) => {
    const from = Number(el.dataset.countFrom ?? 0);
    const to = Number(el.dataset.countTo ?? 0);
    const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
    if (reduce) { el.textContent = fmt(to); return; }
    // 先停在最低點，再沿著對數曲線回升（和圖表的畫線同步）
    el.textContent = fmt(from);
    const start = performance.now() + 500;
    const dur = 2300;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / dur));
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      el.textContent = fmt(from * Math.pow(to / from, e));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  if (reduce || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('in'));
    counters.forEach((c) => (c.textContent = Number(c.dataset.countTo).toLocaleString('en-US')));
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target as HTMLElement;
        el.classList.add('in');
        el.querySelectorAll<HTMLElement>('[data-count-to]').forEach(runCounter);
        io.unobserve(el);
      });
    },
    { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
  );
  counters.forEach((c) => (c.textContent = Number(c.dataset.countFrom).toLocaleString('en-US')));
  els.forEach((el) => io.observe(el));
}
