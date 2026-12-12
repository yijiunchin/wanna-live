// 由 app-core 負責：殼層、路由（自寫 hash router）、登入、照護圈。
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Activity, Bot, CloudOff, FlaskConical, Grid2x2, LogOut, Pill, Sun, Users, Utensils,
  type LucideIcon,
} from 'lucide-react';
import type { Role, Scope } from '@wannalive/care';
import './app.css';
import { I18nContext, initialLang, translate, useI18n, type DictKey, type Lang } from './i18n';
import { useReminderNotifications } from './lib/useReminderNotifications';
import { api, isDemo, isOffline, onOfflineChange, type Me } from './lib/api';
import { DEMO_CIRCLE_ID } from './lib/offline';
import { applyFont, initialFont } from './lib/prefs';
import { href, navigate, useHashPath } from './lib/router';
import { SessionContext, useSession, type Session } from './lib/session';
import { Loading, Logo } from './components/ui';
import HeaderControls from './components/HeaderControls';
import Welcome from './screens/Welcome';
import Today from './screens/Today';
import DataTransfer from './screens/DataTransfer';
import Handoff from './screens/Handoff';
import Permissions from './screens/Permissions';
import History from './screens/History';
import Journey from './screens/Journey';
import Circle, { NoCircle } from './screens/Circle';
import Wall from './screens/Wall';
import Chat from './screens/Chat';
import Settings from './screens/Settings';
import More, { NoAccess } from './screens/More';
import MedsPage from './features/health/MedsPage';
import NutritionPage from './features/health/NutritionPage';
import AllergyPage from './features/health/AllergyPage';
import LabsPage from './features/health/LabsPage';
import FinancePage from './features/finance/FinancePage';
import { StageOnboarding } from './components/StageSetup';
import { needsStageOnboarding, stagePending } from './lib/stage';

export default function App() {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem('wl-lang', l); } catch {}
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { applyFont(initialFont()); }, []);
  const i18n = useMemo(() => ({ lang, setLang, t: (k: DictKey, v?: Record<string, string | number>) => translate(lang, k, v) }), [lang, setLang]);
  return (
    <I18nContext.Provider value={i18n}>
      <Gate />
    </I18nContext.Provider>
  );
}

function Gate() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const load = useCallback(() => {
    api.me().then(setMe, () => setMe(null));
  }, []);
  useEffect(load, [load]);
  // 在別的視窗登出後：任何 API 回 401，或切回這個視窗時發現沒有登入，就回到登入頁。
  useEffect(() => {
    const signedOut = () => { setMe(null); navigate('/today'); };
    const recheck = () => { if (document.visibilityState === 'visible') api.me().then(setMe, signedOut); };
    window.addEventListener('wl-unauthorized', signedOut);
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      window.removeEventListener('wl-unauthorized', signedOut);
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, []);

  const session = useMemo<Session | null>(() => {
    if (!me) return null;
    const circle = me.circles[0] ?? null;
    const role: Role = circle?.role ?? me.user.role;
    const scopes: Scope[] = circle?.scopes ?? [];
    return {
      user: me.user, circle, role, scopes,
      can: (s) => role === 'patient' || scopes.includes(s),
      refresh: load,
      logout: () => { void api.logout().then(() => { setMe(null); navigate('/today'); }); },
    };
  }, [me, load]);

  if (me === undefined) return <div className="wl-boot"><Logo size={56} /><Loading /></div>;
  if (!session) return <Welcome onAuthed={load} />;
  return (
    <SessionContext.Provider value={session}>
      <PatientNameI18n>
        <Shell />
      </PatientNameI18n>
    </SessionContext.Provider>
  );
}

/** 介面文案以示範病人「小盧／Lu」撰寫；在真實照護圈裡換成該圈病人的稱呼。 */
function PatientNameI18n({ children }: { children: ReactNode }) {
  const base = useI18n();
  const s = useSession();
  const name = s.circle && s.circle.id !== DEMO_CIRCLE_ID
    ? s.circle.name.replace(/（示範）$/, '').replace(/\s*的照護圈$/, '').replace(/['’]s care circle$/i, '').trim()
    : '';
  const value = useMemo(() => {
    if (!name) return base;
    return {
      ...base,
      t: (k: DictKey, v?: Record<string, string | number>) =>
        base.t(k, v).replace(/小盧/g, name).replace(/\bLu(?=\b|’|')/g, name),
    };
  }, [base, name]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

interface NavItem { path: string; key: DictKey; icon: LucideIcon; scope?: Scope }
const NAV: NavItem[] = [
  { path: '/today', key: 'nav_today', icon: Sun },
  { path: '/journey', key: 'nav_journey', icon: Activity, scope: 'timeline' },
  { path: '/meds', key: 'nav_meds', icon: Pill, scope: 'meds' },
  { path: '/nutrition', key: 'nav_nutrition', icon: Utensils, scope: 'nutrition' },
  { path: '/ai', key: 'nav_ai', icon: Bot },
  { path: '/circle', key: 'nav_circle', icon: Users },
  { path: '/more', key: 'nav_more', icon: Grid2x2 },
];
const MORE_PATHS = ['/more', '/handoff', '/data', '/permissions', '/history', '/labs', '/allergy', '/finance', '/wall'];

function Shell() {
  const { t, lang } = useI18n();
  useReminderNotifications(lang);
  const s = useSession();
  const path = useHashPath();
  const reduce = useReducedMotion();
  const [offline, setOffline] = useState(isOffline());
  useEffect(() => onOfflineChange(setOffline), []);
  const nav = s.circle ? NAV.filter((n) => !n.scope || s.can(n.scope)) : NAV.filter((n) => n.path === '/today' || n.path === '/more');
  const base = '/' + (path.split('/')[1] ?? 'today');
  const activeFor = (p: string) => base === p || (p === '/more' && MORE_PATHS.includes(base));

  return (
    <div className="wl-shell">
      {/* 用按鈕而不是 href="#wl-main" 的連結：App 用 hash 路由，改 hash 會換頁 */}
      <button type="button" className="wl-skip" onClick={() => document.getElementById('wl-main')?.focus()}>{t('skipToMain')}</button>
      <nav className="wl-rail" aria-label={t('mainNav')}>
        <a className="wl-rail-brand" href={href('/today')} aria-label="WannaLive">
          <Logo size={34} />
          <span>WannaLive</span>
        </a>
        <ul>
          {nav.map((n) => <NavLink key={n.path} item={n} active={activeFor(n.path)} variant="rail" />)}
        </ul>
        <div className="wl-rail-foot"><HeaderControls showSettings showGuide={false} /></div>
      </nav>

      <div className="wl-main-col">
        <div className="wl-sticky-top">
        {isDemo() && (
          <div className="wl-demobar" role="status">
            <span className="wl-demobar-tag"><FlaskConical size={14} aria-hidden="true" />{t('demoBarTag')}</span>
            <span className="wl-demobar-text">{t('demoBarText', { role: t(`role_${s.role}` as DictKey) })}</span>
            <span className="wl-demobar-short">{t('demoBarShort', { role: t(`role_${s.role}` as DictKey) })}</span>
            <button type="button" className="wl-demobar-exit" onClick={() => s.logout()}>
              <LogOut size={14} aria-hidden="true" />{t('demoBarExit')}
            </button>
          </div>
        )}
        <header className="wl-topbar">
          <a className="wl-top-brand" href={href('/today')} aria-label="WannaLive">
            <Logo size={30} /><span>WannaLive</span>
          </a>
          <HeaderControls showSettings />
        </header>
        </div>
        {offline && isDemo() && (
          <div className="wl-offline" role="status"><CloudOff size={16} aria-hidden="true" />{t('offlineBanner')}</div>
        )}
        {/* 不用 AnimatePresence mode="wait"：某些頁面（例如用藥頁的 layout 動畫）會讓離場動畫卡住，導致換頁後畫面停在舊頁。 */}
        <motion.main
            id="wl-main" key={path} className="wl-main" tabIndex={-1}
            initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <Route path={path} />
          </motion.main>
      </div>

      <nav className="wl-tabbar" aria-label={t('mainNav')}>
        <ul>
          {nav.map((n) => <NavLink key={n.path} item={n} active={activeFor(n.path)} variant="tab" />)}
        </ul>
      </nav>
    </div>
  );
}

function NavLink({ item, active, variant }: { item: NavItem; active: boolean; variant: 'rail' | 'tab' }) {
  const { t } = useI18n();
  const Icon = item.icon;
  return (
    <li>
      <a href={href(item.path)} className={`wl-nav-${variant}`} aria-current={active ? 'page' : undefined}>
        {active && <motion.span layoutId={`nav-${variant}`} className="wl-nav-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
        <Icon size={variant === 'tab' ? 22 : 20} aria-hidden="true" />
        <span>{t(item.key)}</span>
      </a>
    </li>
  );
}

function Guard({ scope, children }: { scope: Scope; children: ReactNode }) {
  const s = useSession();
  return s.can(scope) ? children : <NoAccess />;
}

function Route({ path }: { path: string }) {
  const s = useSession();
  const { lang } = useI18n();
  const circleId = s.circle?.id ?? DEMO_CIRCLE_ID;
  const [, seg, arg] = path.split('/');
  const feature = (node: ReactNode) => <div className="wl-page wl-feature">{node}</div>;
  // 剛註冊：先問目前治療階段（lib/stage.ts）。
  if (needsStageOnboarding({ demo: isDemo(), pending: stagePending(), seg })) return <StageOnboarding />;
  // 還沒加入照護圈：除了設定頁，其他頁面都改顯示加入說明（避免用示範圈 id 打 API 而全部 404）。
  if (!s.circle && seg !== 'settings' && seg !== 'more') return <NoCircle inviteCode={seg === 'invite' ? arg : undefined} />;
  switch (seg) {
    case 'journey': return <Guard scope="timeline"><Journey /></Guard>;
    case 'meds': return <Guard scope="meds">{feature(<MedsPage circleId={circleId} lang={lang} />)}</Guard>;
    case 'nutrition': return <Guard scope="nutrition">{feature(<NutritionPage circleId={circleId} lang={lang} />)}</Guard>;
    case 'permissions': return <Permissions />;
    case 'data': return <DataTransfer />;
    case 'handoff': return <Handoff />;
    case 'history': return <Guard scope="timeline"><History /></Guard>;
    case 'labs': return <Guard scope="labs">{feature(<LabsPage circleId={circleId} lang={lang} />)}</Guard>;
    case 'allergy': return <Guard scope="allergy">{feature(<AllergyPage circleId={circleId} lang={lang} />)}</Guard>;
    case 'finance': return <Guard scope="finance">{feature(<FinancePage circleId={circleId} lang={lang} />)}</Guard>;
    case 'wall': return <Guard scope="wall"><Wall /></Guard>;
    case 'ai': return <Chat />;
    case 'circle': return <Circle />;
    case 'invite': return <Circle inviteCode={arg} />;
    case 'more': return <More />;
    case 'settings': return <Settings />;
    default: return <Today />;
  }
}
