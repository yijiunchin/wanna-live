// 本機外觀偏好：主題、字級。語言在 i18n.ts。
export type ThemePref = 'light' | 'dark' | 'system';
export type FontPref = 'sm' | 'md' | 'lg' | 'xl';

export const FONT_PX: Record<FontPref, number> = { sm: 15, md: 17, lg: 19, xl: 21 };

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} };

export function initialTheme(): ThemePref {
  const v = get('wl-theme');
  return v === 'light' || v === 'dark' ? v : 'system';
}

export function applyTheme(t: ThemePref) {
  if (t === 'system') { delete document.documentElement.dataset.theme; set('wl-theme', null); }
  else { document.documentElement.dataset.theme = t; set('wl-theme', t); }
}

export function initialFont(): FontPref {
  const v = get('wl-font');
  return v === 'sm' || v === 'lg' || v === 'xl' ? v : 'md';
}

export function applyFont(f: FontPref) {
  document.documentElement.style.fontSize = `${FONT_PX[f]}px`;
  set('wl-font', f);
}
