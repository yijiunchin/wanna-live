import { useEffect, useState } from 'react';
import { BookOpen, Languages, Monitor, Moon, Settings, Sun } from 'lucide-react';
import { href, useHashPath } from '../lib/router';
import { useI18n } from '../i18n';
import { applyTheme, initialTheme, type ThemePref } from '../lib/prefs';

export function setThemeEverywhere(n: ThemePref) {
  applyTheme(n);
  window.dispatchEvent(new CustomEvent('wl-theme', { detail: n }));
}

export function useThemePref(): ThemePref {
  const [theme, setTheme] = useState<ThemePref>(initialTheme);
  useEffect(() => {
    const on = (e: Event) => setTheme((e as CustomEvent<ThemePref>).detail);
    window.addEventListener('wl-theme', on);
    return () => window.removeEventListener('wl-theme', on);
  }, []);
  return theme;
}

export default function HeaderControls({ showSettings = false, showGuide = true }: { showSettings?: boolean; showGuide?: boolean }) {
  const path = useHashPath();
  const { t, lang, setLang } = useI18n();
  const theme = useThemePref();
  const next: Record<ThemePref, ThemePref> = { system: 'light', light: 'dark', dark: 'system' };
  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
  const themeName = t(theme === 'light' ? 'themeLight' : theme === 'dark' ? 'themeDark' : 'themeSystem');
  return (
    <div className="wl-controls">
      {showGuide && (
        <a className="wl-chip-btn" href={lang === 'en' ? '/docs/en/user/quick-start/' : '/docs/user/quick-start/'} target="_blank" rel="noopener" title={t('newTab')}>
          <BookOpen size={16} aria-hidden="true" /><span>{t('userGuide')}</span>
        </a>
      )}
      <button type="button" className="wl-chip-btn" onClick={() => setLang(lang === 'zh-TW' ? 'en' : 'zh-TW')} aria-label={t('langLabel')} lang={lang === 'zh-TW' ? 'en' : 'zh-TW'}>
        <Languages size={16} aria-hidden="true" /><span>{t('langToggle')}</span>
      </button>
      <button type="button" className="wl-icon-btn" title={themeName} aria-label={`${t('themeLabel')}: ${themeName}`} onClick={() => setThemeEverywhere(next[theme])}>
        <ThemeIcon size={18} aria-hidden="true" />
      </button>
      {showSettings && (
        <a className="wl-icon-btn" href={href('/settings')} title={t('nav_settings')} aria-label={t('nav_settings')}
          aria-current={path.startsWith('/settings') ? 'page' : undefined}>
          <Settings size={18} aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
