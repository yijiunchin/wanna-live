import { useState, type SubmitEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CalendarHeart, Clock, Feather, Flag, Heart, Send, ShieldCheck } from 'lucide-react';
import type { Role } from '@wannalive/care';
import { roleKey, useI18n, type DictKey } from '../i18n';
import { api, type WallKind, type WallPost } from '../lib/api';
import { DEMO_CIRCLE_ID } from '../lib/offline';
import { useAsync, useSession } from '../lib/session';
import { Card, ErrorNote, Loading, Page, PageHeader, RoleAvatar, Segmented, rise } from '../components/ui';

const KIND_ICON = { cheer: Heart, diary: Feather, milestone: Flag } as const;
const KIND_TONE = { cheer: 'var(--wl-rose)', diary: 'var(--wl-sky)', milestone: 'var(--wl-gold)' } as const;

/** deliverOn：YYYY-MM-DD 或 event:chemo-day:3／event:discharge／event:transplant-day:7 */
export function describeDelivery(d: string, t: ReturnType<typeof useI18n>['t'], lang: string): string {
  // 只有日期的字串要當本地日期解析；直接 new Date('2026-05-01') 會被當成 UTC 午夜，台灣以西的時區會差一天
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Date(`${d}T00:00:00`).toLocaleDateString(lang, { month: 'long', day: 'numeric' });
  if (/^\d{4}-\d{2}-\d{2}/.test(d)) return new Date(d).toLocaleDateString(lang, { month: 'long', day: 'numeric' });
  const [, ev, n] = d.split(':');
  if (ev === 'chemo-day') return t('deliverEventChemo', { n: n ?? 1 });
  if (ev === 'transplant-day') return t('deliverEventTransplant', { n: n ?? 1 });
  if (ev === 'discharge') return t('deliverEventDischarge');
  return d;
}

export function WallCard({ post, index = 0, compact }: { post: WallPost; index?: number; compact?: boolean }) {
  const { t, lang } = useI18n();
  const reduce = useReducedMotion();
  const kind = (post.kind in KIND_ICON ? post.kind : 'cheer') as WallKind;
  const Icon = KIND_ICON[kind];
  const role = (post.authorRole ?? 'friend') as Role;
  return (
    <motion.article
      className={`wl-post ${compact ? 'compact' : ''}`} data-kind={kind} style={{ ['--tone' as string]: KIND_TONE[kind] }}
      initial={reduce ? false : { opacity: 0, y: 16, rotate: compact ? 0 : index % 2 ? 0.6 : -0.6 }}
      whileInView={{ opacity: 1, y: 0, rotate: 0 }} viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.5, delay: Math.min(index, 6) * 0.05, ease: [0.22, 1, 0.36, 1] }}
    >
      <header className="wl-post-head">
        <RoleAvatar role={role} size={compact ? 30 : 38} />
        <div>
          <p className="wl-strong">{post.authorName ?? t(roleKey(role))}</p>
          <p className="wl-muted wl-small">{t(roleKey(role))} · {new Date(post.createdAt).toLocaleDateString(lang, { month: 'short', day: 'numeric' })}</p>
        </div>
        <span className="wl-post-kind"><Icon size={14} aria-hidden="true" />{t(`wallKind_${kind}` as DictKey)}</span>
      </header>
      {role === 'case_manager' && (
        <p className="wl-post-sched wl-post-cm"><ShieldCheck size={14} aria-hidden="true" />{t('wallFromCM')}</p>
      )}
      <p className="wl-post-body">{post.body}</p>
      {post.deliverOn && (
        <p className="wl-post-sched"><Clock size={14} aria-hidden="true" />{t('scheduledFor', { when: describeDelivery(post.deliverOn, t, lang) })}</p>
      )}
    </motion.article>
  );
}

export default function Wall() {
  const { t, lang } = useI18n();
  const s = useSession();
  const cid = s.circle?.id ?? DEMO_CIRCLE_ID;
  const posts = useAsync(() => api.wall(cid), [cid, lang]);
  const [kind, setKind] = useState<WallKind>('cheer');
  const [body, setBody] = useState('');
  const [when, setWhen] = useState<'now' | 'date' | 'event'>('now');
  const [date, setDate] = useState('');
  const [ev, setEv] = useState('chemo-day');
  const [evN, setEvN] = useState(3);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState('');

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    const deliverOn = when === 'date' && date ? date : when === 'event' ? (ev === 'discharge' ? 'event:discharge' : `event:${ev}:${evN}`) : null;
    setBusy(true);
    try {
      await api.postWall(cid, { body: body.trim(), kind, deliverOn });
      setBody(''); setWhen('now');
      setFlash(t(deliverOn ? 'wallScheduled' : 'wallPosted'));
      setTimeout(() => setFlash(''), 3500);
      posts.reload();
    } catch { setFlash(t('errorGeneric')); }
    setBusy(false);
  };

  const list = posts.data ?? [];

  return (
    <Page className="wl-wall">
      <PageHeader title={t('wallTitle')} lead={t('wallLead')} />
      <Card className="wl-composer" tone="var(--wl-rose)" aria-labelledby="comp-h">
        <h2 id="comp-h" className="wl-sr">{t('wallPost')}</h2>
        <form onSubmit={submit}>
          <Segmented value={kind} onChange={setKind} label={t('wallTitle')}
            options={(['cheer', 'diary', 'milestone'] as WallKind[]).map((k) => ({ value: k, label: t(`wallKind_${k}` as DictKey) }))} />
          <label className="wl-sr" htmlFor="wall-body">{t(`wallPlaceholder_${kind}` as DictKey)}</label>
          <textarea id="wall-body" className="wl-textarea" rows={4} value={body} onChange={(e) => setBody(e.target.value)}
            placeholder={t(`wallPlaceholder_${kind}` as DictKey)} maxLength={1000} />
          <fieldset className="wl-deliver">
            <legend><CalendarHeart size={16} aria-hidden="true" />{t('deliverWhen')}</legend>
            <Segmented value={when} onChange={setWhen} label={t('deliverWhen')}
              options={[{ value: 'now', label: t('deliverNow') }, { value: 'date', label: t('deliverDate') }, { value: 'event', label: t('deliverEvent') }]} />
            <AnimatePresence initial={false}>
              {when === 'date' && (
                <motion.div key="d" className="wl-deliver-opts" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  <label className="wl-field"><span>{t('deliverDate')}</span>
                    <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
                  </label>
                </motion.div>
              )}
              {when === 'event' && (
                <motion.div key="e" className="wl-deliver-opts wl-row" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  <label className="wl-field"><span>{t('deliverEvent')}</span>
                    <select value={ev} onChange={(e) => setEv(e.target.value)}>
                      <option value="chemo-day">{t('deliverEventChemo', { n: 'N' })}</option>
                      <option value="transplant-day">{t('deliverEventTransplant', { n: 'N' })}</option>
                      <option value="discharge">{t('deliverEventDischarge')}</option>
                    </select>
                  </label>
                  {ev !== 'discharge' && (
                    <label className="wl-field wl-field-sm"><span>N</span>
                      <input type="number" min={0} max={365} value={evN} onChange={(e) => setEvN(Number(e.target.value))} />
                    </label>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </fieldset>
          <div className="wl-composer-foot">
            <AnimatePresence>{flash && <motion.span className="wl-flash" role="status" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{flash}</motion.span>}</AnimatePresence>
            <button type="submit" className="wl-btn wl-btn-rose" disabled={busy || !body.trim()}><Send size={16} aria-hidden="true" />{t('wallPost')}</button>
          </div>
        </form>
      </Card>

      {posts.loading && !posts.data ? <Loading /> : posts.error ? <ErrorNote onRetry={posts.reload} /> : (
        <motion.div className="wl-wall-list" variants={rise}>
          {list.length === 0 ? <p className="wl-empty">{t('wallEmpty')}</p> : list.map((p, i) => <WallCard key={p.id} post={p} index={i} />)}
        </motion.div>
      )}
    </Page>
  );
}
