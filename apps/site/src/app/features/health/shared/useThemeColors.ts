// recharts 需要實際色碼；從 --wl-* 變數讀出，主題切換時重新讀取。
import { useEffect, useState } from 'react';

const NAMES = ['--wl-sunrise', '--wl-sunrise-strong', '--wl-gold', '--wl-rose', '--wl-sky', '--wl-leaf', '--wl-alert', '--wl-text', '--wl-text-muted', '--wl-border', '--wl-bg-elevated', '--wl-surface'] as const;
export type ThemeColors = Record<(typeof NAMES)[number], string>;

function read(): ThemeColors {
  const out = {} as ThemeColors;
  if (typeof window === 'undefined') {
    for (const n of NAMES) out[n] = 'currentColor';
    return out;
  }
  const cs = getComputedStyle(document.documentElement);
  for (const n of NAMES) out[n] = cs.getPropertyValue(n).trim() || 'currentColor';
  return out;
}

export function useThemeColors(): ThemeColors {
  const [colors, setColors] = useState<ThemeColors>(read);
  useEffect(() => {
    const update = () => setColors(read());
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', update);
    update();
    return () => {
      mo.disconnect();
      mq.removeEventListener('change', update);
    };
  }, []);
  return colors;
}
