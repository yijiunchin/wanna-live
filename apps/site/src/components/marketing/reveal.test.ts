// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initReveal } from './reveal';

function setup() {
  document.body.innerHTML = `
    <section class="reveal" id="a"><span data-count-from="20" data-count-to="5100"></span></section>
    <section class="reveal" id="b"></section>`;
}

function mockMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('initReveal', () => {
  it('shows everything at once when the user prefers less motion', () => {
    setup();
    mockMotion(true);
    initReveal();
    expect(document.querySelectorAll('.reveal.in')).toHaveLength(2);
    expect(document.querySelector('[data-count-to]')?.textContent).toBe('5,100');
  });

  it('falls back to the final state without IntersectionObserver', () => {
    setup();
    mockMotion(false);
    // happy-dom 定義了 IntersectionObserver；刪掉屬性才會走「不支援」分支
    const saved = Object.getOwnPropertyDescriptor(window, 'IntersectionObserver');
    delete (window as { IntersectionObserver?: unknown }).IntersectionObserver;
    initReveal();
    if (saved) Object.defineProperty(window, 'IntersectionObserver', saved);
    expect(document.querySelectorAll('.reveal.in')).toHaveLength(2);
    expect(document.querySelector('[data-count-to]')?.textContent).toBe('5,100');
  });

  describe('with IntersectionObserver', () => {
    let callback: (entries: { isIntersecting: boolean; target: Element }[]) => void;
    const observe = vi.fn();
    const unobserve = vi.fn();
    let frames: FrameRequestCallback[] = [];
    let now = 0;

    beforeEach(() => {
      setup();
      mockMotion(false);
      frames = [];
      now = 0;
      observe.mockClear();
      unobserve.mockClear();
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(cb: typeof callback) {
            callback = cb;
          }
          observe = observe;
          unobserve = unobserve;
        },
      );
      vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
      vi.spyOn(performance, 'now').mockImplementation(() => now);
    });

    const flush = (at: number) => {
      now = at;
      const run = frames;
      frames = [];
      for (const f of run) f(at);
    };

    it('starts counters at the low point and observes every section', () => {
      initReveal();
      expect(observe).toHaveBeenCalledTimes(2);
      expect(document.querySelector('[data-count-to]')?.textContent).toBe('20');
      expect(document.querySelectorAll('.reveal.in')).toHaveLength(0);
    });

    it('reveals a section once and counts up along the curve to the final value', () => {
      initReveal();
      const a = document.getElementById('a') as HTMLElement;
      const b = document.getElementById('b') as HTMLElement;
      callback([
        { isIntersecting: false, target: b },
        { isIntersecting: true, target: a },
      ]);
      expect(a.classList.contains('in')).toBe(true);
      expect(b.classList.contains('in')).toBe(false);
      expect(unobserve).toHaveBeenCalledWith(a);

      const counter = a.querySelector('[data-count-to]') as HTMLElement;
      flush(500); // 還在起始延遲內
      expect(counter.textContent).toBe('20');
      flush(500 + 2300 * 0.25); // 前半段
      const early = Number(counter.textContent?.replace(/,/g, ''));
      flush(500 + 2300 * 0.75); // 後半段
      const late = Number(counter.textContent?.replace(/,/g, ''));
      expect(early).toBeGreaterThan(20);
      expect(late).toBeGreaterThan(early);
      flush(500 + 2300);
      expect(counter.textContent).toBe('5,100');
      expect(frames).toHaveLength(0);
    });
  });
});
