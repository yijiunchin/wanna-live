import { useState, type SubmitEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { ROLES, type Role } from '@wannalive/care';
import { roleKey, useI18n, type DictKey } from '../i18n';
import { api, ApiError } from '../lib/api';
import { markStagePending } from '../lib/stage';
import HeaderControls from '../components/HeaderControls';
import { Logo, RoleAvatar, ROLE_TONE, Segmented, rise, stagger } from '../components/ui';

export default function Welcome({ onAuthed }: { onAuthed: () => void }) {
  const { t, lang } = useI18n();
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState<Role | 'form' | null>(null);
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [err, setErr] = useState('');
  const [form, setForm] = useState({ email: '', password: '', displayName: '', role: 'family' as Role });

  const demo = async (role: Role) => {
    setBusy(role); setErr('');
    try { await api.demoLogin(role); onAuthed(); } catch { setErr(t('backendDown')); setBusy(null); }
  };

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    setBusy('form'); setErr('');
    try {
      if (tab === 'login') await api.login({ email: form.email, password: form.password });
      else { await api.register({ ...form, locale: lang }); markStagePending(); }
      onAuthed();
    } catch (x) {
      const net = x instanceof ApiError && (x.status === 0 || x.status >= 500 || x.status === 404);
      setErr(net ? t('backendDown') : t(tab === 'login' ? 'authFailed' : 'registerFailed'));
      setBusy(null);
    }
  };

  return (
    <div className="wl-welcome">
      <div className="wl-welcome-sky" aria-hidden="true">
        <motion.div className="wl-sun" initial={reduce ? false : { y: 120, opacity: 0.2 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }} />
        <div className="wl-horizon-line" />
      </div>
      <div className="wl-welcome-top">
        <a className="wl-chip-btn wl-back-home" href={lang === 'en' ? '/en/' : '/'}>
          <ArrowLeft size={16} aria-hidden="true" /><span>{t('backHome')}</span>
        </a>
        <HeaderControls />
      </div>

      <motion.div className="wl-welcome-inner" variants={stagger} initial={reduce ? false : 'hidden'} animate="show">
        <motion.div className="wl-welcome-hero" variants={rise}>
          <Logo size={64} />
          <h1>WannaLive</h1>
          <p className="wl-welcome-tag">{t('tagline')}</p>
          <p className="wl-lead">{t('taglineLong')}</p>
        </motion.div>

        <motion.section className="wl-demo" variants={rise} aria-labelledby="demo-h">
          <div className="wl-demo-head">
            <Sparkles size={20} aria-hidden="true" />
            <h2 id="demo-h">{t('demoTitle')}</h2>
          </div>
          <p className="wl-muted">{t('demoLead')}</p>
          <motion.ul className="wl-role-grid" variants={stagger}>
            {ROLES.map((r) => (
              <motion.li key={r} variants={rise}>
                <motion.button
                  className="wl-role-card" style={{ ['--tone' as string]: ROLE_TONE[r] }}
                  onClick={() => demo(r)} disabled={busy !== null}
                  whileHover={reduce ? undefined : { y: -3 }} whileTap={reduce ? undefined : { scale: 0.97 }}
                  aria-label={`${t('demoEnter')}：${t(roleKey(r))}`}
                >
                  <RoleAvatar role={r} size={48} />
                  <span className="wl-role-name">{t(roleKey(r))}</span>
                  <span className="wl-role-desc">{t(`roleDesc_${r}` as DictKey)}</span>
                  <span className="wl-role-go" aria-hidden="true">{busy === r ? <span className="wl-sunspin sm" /> : <ArrowRight size={16} />}</span>
                </motion.button>
              </motion.li>
            ))}
          </motion.ul>
          <p className="wl-fineprint">{t('privacyNote')}</p>
        </motion.section>

        <motion.section className="wl-auth wl-card" variants={rise} aria-label={t(tab === 'login' ? 'loginTab' : 'registerTab')}>
          <p className="wl-divider"><span>{t('orDivider')}</span></p>
          <Segmented value={tab} onChange={(v) => { setTab(v); setErr(''); }} label={t('orDivider')}
            options={[{ value: 'login', label: t('loginTab') }, { value: 'register', label: t('registerTab') }]} />
          <form onSubmit={submit} className="wl-form">
            {tab === 'register' && (
              <label className="wl-field"><span>{t('displayName')}</span>
                <input required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} autoComplete="nickname" />
              </label>
            )}
            <label className="wl-field"><span>{t('email')}</span>
              <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" />
            </label>
            <label className="wl-field"><span>{t('password')}</span>
              <input required type="password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'} />
            </label>
            {tab === 'register' && (
              <fieldset className="wl-fieldset">
                <legend>{t('chooseRole')}</legend>
                <div className="wl-role-pick">
                  {ROLES.map((r) => (
                    <label key={r} className="wl-role-opt" style={{ ['--tone' as string]: ROLE_TONE[r] }} data-on={form.role === r}>
                      <input type="radio" name="role" value={r} checked={form.role === r} onChange={() => setForm({ ...form, role: r })} />
                      <RoleAvatar role={r} size={36} />
                      <span>{t(roleKey(r))}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {err && <p className="wl-form-err" role="alert">{err}</p>}
            <button type="submit" className="wl-btn wl-btn-primary wl-btn-block" disabled={busy !== null}>
              {busy === 'form' ? <span className="wl-sunspin sm" /> : t(tab === 'login' ? 'loginBtn' : 'registerBtn')}
            </button>
          </form>
        </motion.section>
      </motion.div>
    </div>
  );
}
