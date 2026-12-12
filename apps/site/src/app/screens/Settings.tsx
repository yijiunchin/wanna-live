import { useEffect, useState, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { Bell, Bot, Clock, LogOut, Palette, Salad, X } from 'lucide-react';
import { roleKey, useI18n } from '../i18n';
import { api, type Preferences } from '../lib/api';
import { applyFont, initialFont, type FontPref, type ThemePref } from '../lib/prefs';
import { useSession } from '../lib/session';
import { Card, Page, PageHeader, RoleAvatar, Segmented, Switch, rise } from '../components/ui';
import AiProviderSettings from '../components/AiProvider';
import { StageSettingsCard } from '../components/StageSetup';
import { setThemeEverywhere, useThemePref } from '../components/HeaderControls';

const DEFAULTS: Required<Pick<Preferences, 'diet' | 'wakeTime' | 'sleepTime' | 'aiTone' | 'notifications'>> = {
  diet: { likes: [], dislikes: [], vegetarian: false }, wakeTime: '07:00', sleepTime: '22:30', aiTone: 'gentle', notifications: false,
};

function TagInput({ label, tags, onChange, tone }: { label: string; tags: string[]; onChange: (t: string[]) => void; tone: string }) {
  const { t } = useI18n();
  const [v, setV] = useState('');
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && !e.nativeEvent.isComposing && v.trim()) {
      e.preventDefault();
      if (!tags.includes(v.trim())) onChange([...tags, v.trim()]);
      setV('');
    }
  };
  return (
    <div className="wl-field" style={{ ['--tone' as string]: tone }}>
      <span>{label}</span>
      <div className="wl-tags">
        {tags.map((x) => (
          <span key={x} className="wl-tag">{x}
            <button type="button" aria-label={`${t('close')} ${x}`} onClick={() => onChange(tags.filter((y) => y !== x))}><X size={12} /></button>
          </span>
        ))}
        <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={onKey} placeholder={t('addTag')} aria-label={label} />
      </div>
    </div>
  );
}

export default function Settings() {
  const { t, lang, setLang } = useI18n();
  const s = useSession();
  const theme = useThemePref();
  const [font, setFont] = useState<FontPref>(initialFont);
  const [p, setP] = useState<Preferences>({});
  const [status, setStatus] = useState<'' | 'saving' | 'saved' | 'error'>('');

  useEffect(() => { api.preferences().then((x) => setP((cur) => ({ ...(x ?? {}), ...cur })), () => {}); }, []);

  const merged = { ...DEFAULTS, ...p, diet: { ...DEFAULTS.diet, ...(p.diet ?? {}) } };
  const update = (patch: Partial<Preferences>) => setP((cur) => ({ ...cur, ...patch }));

  const save = async () => {
    setStatus('saving');
    try {
      await api.savePreferences({ ...merged, lang, theme, fontSize: font });
      // 讓 App 的提醒通知立刻依新的開關啟用或停用
      window.dispatchEvent(new CustomEvent('wl-preferences-saved', { detail: { notifications: merged.notifications } }));
      setStatus('saved'); setTimeout(() => setStatus(''), 2000);
    } catch { setStatus('error'); }
  };

  const toggleNotify = async (on: boolean) => {
    if (on && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch {}
    }
    update({ notifications: on });
  };

  return (
    <Page className="wl-settings">
      <PageHeader title={t('settingsTitle')} lead={t('settingsLead')} />

      <motion.div className="wl-account" variants={rise}>
        <RoleAvatar role={s.role} size={52} />
        <div>
          <p className="wl-strong">{s.user.displayName}</p>
          <p className="wl-muted wl-small">{t(roleKey(s.role))} · {s.user.email}</p>
        </div>
        <button type="button" className="wl-btn wl-btn-ghost" onClick={s.logout}><LogOut size={16} aria-hidden="true" />{t('logout')}</button>
      </motion.div>

      <StageSettingsCard />

      <div className="wl-grid">
        <Card aria-labelledby="sd-h" tone="var(--wl-sunrise)">
          <h2 id="sd-h" className="wl-card-title"><Palette size={18} aria-hidden="true" />{t('secDisplay')}</h2>
          <div className="wl-setting"><span>{t('language')}</span>
            <Segmented value={lang} onChange={setLang} label={t('language')} options={[{ value: 'zh-TW', label: '繁體中文' }, { value: 'en', label: 'English' }]} />
          </div>
          <div className="wl-setting"><span>{t('theme')}</span>
            <Segmented<ThemePref> value={theme} onChange={setThemeEverywhere} label={t('theme')}
              options={[{ value: 'light', label: t('themeLight') }, { value: 'dark', label: t('themeDark') }, { value: 'system', label: t('themeSystem') }]} />
          </div>
          <div className="wl-setting"><span>{t('fontSize')}</span>
            <Segmented<FontPref> value={font} onChange={(f) => { setFont(f); applyFont(f); }} label={t('fontSize')}
              options={[{ value: 'sm', label: t('fontS') }, { value: 'md', label: t('fontM') }, { value: 'lg', label: t('fontL') }, { value: 'xl', label: t('fontXL') }]} />
          </div>
        </Card>

        <Card aria-labelledby="diet-h" tone="var(--wl-leaf)">
          <h2 id="diet-h" className="wl-card-title"><Salad size={18} aria-hidden="true" />{t('secDiet')}</h2>
          <TagInput label={t('likes')} tags={merged.diet.likes} tone="var(--wl-leaf)" onChange={(likes) => update({ diet: { ...merged.diet, likes } })} />
          <TagInput label={t('dislikes')} tags={merged.diet.dislikes} tone="var(--wl-rose)" onChange={(dislikes) => update({ diet: { ...merged.diet, dislikes } })} />
          <div className="wl-setting row"><span>{t('vegetarian')}</span>
            <Switch checked={merged.diet.vegetarian} label={t('vegetarian')} onChange={(vegetarian) => update({ diet: { ...merged.diet, vegetarian } })} />
          </div>
        </Card>

        <Card aria-labelledby="rh-h" tone="var(--wl-gold)">
          <h2 id="rh-h" className="wl-card-title"><Clock size={18} aria-hidden="true" />{t('secRhythm')}</h2>
          <div className="wl-row">
            <label className="wl-field"><span>{t('wakeTime')}</span><input type="time" value={merged.wakeTime} onChange={(e) => update({ wakeTime: e.target.value })} /></label>
            <label className="wl-field"><span>{t('sleepTime')}</span><input type="time" value={merged.sleepTime} onChange={(e) => update({ sleepTime: e.target.value })} /></label>
          </div>
          <p className="wl-small wl-muted">{t('rhythmHint')}</p>
          <div className="wl-setting row"><span><Bell size={16} aria-hidden="true" /> {t('notifications')}<br /><small className="wl-muted">{t('notificationsHint')}</small></span>
            <Switch checked={merged.notifications} label={t('notifications')} onChange={toggleNotify} />
          </div>
        </Card>

        <Card aria-labelledby="ai-h" tone="var(--wl-sky)">
          <h2 id="ai-h" className="wl-card-title"><Bot size={18} aria-hidden="true" />{t('secAI')}</h2>
          <div className="wl-setting"><span>{t('aiTone')}</span>
            <Segmented value={merged.aiTone} onChange={(aiTone) => update({ aiTone })} label={t('aiTone')}
              options={[{ value: 'gentle', label: t('tone_gentle') }, { value: 'direct', label: t('tone_direct') }, { value: 'concise', label: t('tone_concise') }]} />
          </div>
          <AiProviderSettings />
        </Card>
      </div>

      <motion.div className="wl-save-bar" variants={rise}>
        {status === 'error' && <span className="wl-form-err" role="alert">{t('errorGeneric')}</span>}
        <button type="button" className="wl-btn wl-btn-primary" onClick={save} disabled={status === 'saving'}>{status === 'saved' ? t('saved') : t('save')}</button>
      </motion.div>
    </Page>
  );
}
