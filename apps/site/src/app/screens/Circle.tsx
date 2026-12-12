import { useState, type SubmitEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Copy, KeyRound, Link2, Lock, Share2, UserPlus } from 'lucide-react';
import { ROLES, type Role, type Scope } from '@wannalive/care';
import { roleKey, scopeKey, useI18n } from '../i18n';
import { api, type Member } from '../lib/api';
import { DEMO_CIRCLE_ID } from '../lib/offline';
import { navigate } from '../lib/router';
import { useAsync, useSession } from '../lib/session';
import { Card, ErrorNote, Loading, Page, PageHeader, RoleAvatar, ROLE_TONE, Switch, rise } from '../components/ui';

const ALL_SCOPES: Scope[] = ['timeline', 'meds', 'labs', 'nutrition', 'allergy', 'mood', 'wall', 'finance'];

export default function Circle({ inviteCode }: { inviteCode?: string }) {
  const { t, lang } = useI18n();
  const s = useSession();
  const cid = s.circle?.id ?? DEMO_CIRCLE_ID;
  const ms = useAsync(() => api.members(cid), [cid, lang]);
  const isPatient = s.role === 'patient';

  const toggle = async (m: Member, scope: Scope, on: boolean) => {
    const next = on ? [...new Set([...m.scopes, scope])] : m.scopes.filter((x) => x !== scope);
    const prev = ms.data ?? [];
    ms.setData(prev.map((x) => (x.userId === m.userId ? { ...x, scopes: next } : x)));
    try { await api.setScopes(cid, m.userId, next); } catch { ms.setData(prev); }
  };

  return (
    <Page className="wl-circle">
      <PageHeader title={s.circle?.name ?? t('circleTitle')} lead={t('circleLead')} />

      {inviteCode && <AcceptInvite initial={inviteCode} highlight />}

      <motion.section variants={rise} aria-labelledby="mem-h" className="wl-members-sec">
        <h2 id="mem-h" className="wl-section-title">{t('members')}</h2>
        {!isPatient && <p className="wl-muted wl-small"><Lock size={14} aria-hidden="true" /> {t('scopesHint')}</p>}
        {ms.loading && !ms.data ? <Loading /> : ms.error ? <ErrorNote onRetry={ms.reload} /> : (
          <ul className="wl-members">
            {(ms.data ?? []).map((m, i) => (
              <MemberRow key={m.userId} m={m} index={i} me={m.userId === s.user.id}
                editable={isPatient && m.role !== 'patient'} onToggle={(sc, on) => toggle(m, sc, on)} />
            ))}
          </ul>
        )}
      </motion.section>

      <div className="wl-grid">
        {isPatient || s.role === 'family' || s.role === 'case_manager' ? <InviteCard cid={cid} /> : null}
        {!inviteCode && <AcceptInvite />}
      </div>
    </Page>
  );
}

function MemberRow({ m, index, me, editable, onToggle }: {
  m: Member; index: number; me: boolean; editable: boolean; onToggle: (s: Scope, on: boolean) => void;
}) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  return (
    <motion.li className="wl-member" style={{ ['--tone' as string]: ROLE_TONE[m.role] }}
      initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + index * 0.06, duration: 0.45 }}>
      <button type="button" className="wl-member-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <RoleAvatar role={m.role} size={46} />
        <span className="wl-member-name">
          <span className="wl-strong">{m.displayName}{me && <span className="wl-pill sm">{t('you')}</span>}</span>
          <span className="wl-muted wl-small">{t(roleKey(m.role))}{m.relation ? ` · ${m.relation}` : ''}</span>
        </span>
        <span className="wl-scope-dots">
          <span className="wl-sr">{`${t('scopesTitle')}: ${m.scopes.map((x) => t(scopeKey(x))).join('、')}`}</span>
          {ALL_SCOPES.map((sc) => <span key={sc} aria-hidden="true" data-on={m.scopes.includes(sc)} />)}
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="wl-scopes" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            <p className="wl-small wl-muted">{t('scopesTitle')}</p>
            <ul>
              {ALL_SCOPES.map((sc) => (
                <li key={sc}>
                  <span>{t(scopeKey(sc))}</span>
                  <Switch checked={m.role === 'patient' || m.scopes.includes(sc)} disabled={!editable}
                    label={`${m.displayName}：${t(scopeKey(sc))}`} onChange={(on) => onToggle(sc, on)} />
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function InviteCard({ cid }: { cid: string }) {
  const { t } = useI18n();
  const [role, setRole] = useState<Role>('family');
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const link = code ? `${location.origin}/app/#/invite/${code}` : '';
  const create = async () => {
    setBusy(true);
    try { setCode((await api.invite(cid, role)).code); } catch {}
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  };
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: 'WannaLive', text: t('inviteShareText'), url: link }); } catch {} }
    else void copy();
  };
  return (
    <Card className="wl-invite" tone="var(--wl-sunrise)" aria-labelledby="inv-h">
      <h2 id="inv-h" className="wl-card-title"><UserPlus size={18} aria-hidden="true" />{t('inviteTitle')}</h2>
      <fieldset className="wl-fieldset">
        <legend className="wl-small wl-muted">{t('inviteRole')}</legend>
        <div className="wl-role-pick compact">
          {ROLES.filter((r) => r !== 'patient').map((r) => (
            <label key={r} className="wl-role-opt" data-on={role === r} style={{ ['--tone' as string]: ROLE_TONE[r] }}>
              <input type="radio" name="inv-role" checked={role === r} onChange={() => { setRole(r); setCode(''); }} />
              <RoleAvatar role={r} size={30} /><span>{t(roleKey(r))}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <AnimatePresence mode="wait">
        {code ? (
          <motion.div key="code" className="wl-code-box" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
            <p className="wl-small wl-muted">{t('inviteCode')}</p>
            <p className="wl-code" aria-live="polite">{code}</p>
            <p className="wl-code-link"><Link2 size={14} aria-hidden="true" />{link}</p>
            <div className="wl-row">
              <button type="button" className="wl-btn wl-btn-ghost" onClick={copy}>{copied ? <Check size={16} /> : <Copy size={16} />}{t(copied ? 'copied' : 'copy')}</button>
              <button type="button" className="wl-btn wl-btn-primary" onClick={share}><Share2 size={16} aria-hidden="true" />{t('share')}</button>
            </div>
          </motion.div>
        ) : (
          <motion.button key="btn" className="wl-btn wl-btn-primary wl-btn-block" onClick={create} disabled={busy}>
            <KeyRound size={16} aria-hidden="true" />{t('inviteCreate')}
          </motion.button>
        )}
      </AnimatePresence>
    </Card>
  );
}

export function AcceptInvite({ initial = '', highlight }: { initial?: string; highlight?: boolean }) {
  const { t } = useI18n();
  const s = useSession();
  const [code, setCode] = useState(initial);
  const [relation, setRelation] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    try {
      await api.acceptInvite(code.trim(), relation);
      setMsg({ ok: true, text: t('acceptDone') });
      s.refresh();
      setTimeout(() => navigate('/circle'), 1200);
    } catch { setMsg({ ok: false, text: t('acceptFail') }); }
  };
  return (
    <Card className={`wl-accept ${highlight ? 'hl' : ''}`} tone="var(--wl-leaf)" aria-labelledby="acc-h">
      <h2 id="acc-h" className="wl-card-title"><KeyRound size={18} aria-hidden="true" />{t('acceptTitle')}</h2>
      <form onSubmit={submit}>
        <label className="wl-relation-field">
          <span className="wl-muted wl-small">{t('acceptRelation')}</span>
          <input className="wl-input" value={relation} onChange={(e) => setRelation(e.target.value)} maxLength={30} autoComplete="off" />
        </label>
        <div className="wl-inline-form">
          <label className="wl-sr" htmlFor="inv-code">{t('acceptPlaceholder')}</label>
          <input id="inv-code" className="wl-input wl-code-input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={t('acceptPlaceholder')} autoCapitalize="characters" autoComplete="off" required />
          <button type="submit" className="wl-btn wl-btn-leaf">{t('acceptBtn')}</button>
        </div>
      </form>
      {msg && <p className={msg.ok ? 'wl-ok' : 'wl-form-err'} role="status">{msg.text}</p>}
    </Card>
  );
}

/** 還沒加入任何照護圈的使用者（家屬、個管師、醫師等）：說明如何用邀請碼加入。 */
export function NoCircle({ inviteCode }: { inviteCode?: string }) {
  const { t } = useI18n();
  const s = useSession();
  return (
    <Page className="wl-circle">
      <PageHeader title={t('noCircleTitle')} lead={t('noCircleLead')} />
      <div className="wl-grid">
        <AcceptInvite initial={inviteCode ?? ''} highlight />
        <Card tone="var(--wl-sky)" aria-labelledby="nc-h">
          <h2 id="nc-h" className="wl-card-title"><Share2 size={18} aria-hidden="true" />{t('noCircleHowTitle')}</h2>
          <ol className="wl-steps">
            <li>{t('noCircleStep1')}</li>
            <li>{t('noCircleStep2')}</li>
            <li>{t('noCircleStep3')}</li>
          </ol>
          <p className="wl-muted wl-small">{t(roleKey(s.role))} · {s.user.email}</p>
        </Card>
      </div>
    </Page>
  );
}
