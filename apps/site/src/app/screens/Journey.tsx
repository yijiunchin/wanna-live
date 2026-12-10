import { useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { ChevronRight, Sunrise } from 'lucide-react';
import { seed } from '@wannalive/care';
import { useI18n, type DictKey } from '../i18n';
import { api, type TimelineEvent } from '../lib/api';
import { DEMO_CIRCLE_ID, DIAGNOSED_ON } from '../lib/offline';
import { useAsync, useSession } from '../lib/session';
import { ErrorNote, Loading, Page, PageHeader, Sheet, rise } from '../components/ui';
import ReferenceBadge from '../components/ReferenceBadge';
import { daysSince } from './Today';

export const PHASE_TONE: Record<string, string> = {
  diagnosis: 'var(--wl-alert)', induction: 'var(--wl-sunrise)', consolidation: 'var(--wl-gold)', event: 'var(--wl-rose)',
  discharge: 'var(--wl-leaf)', transplant: 'var(--wl-sky)', engraftment: 'var(--wl-leaf)', maintenance: 'var(--wl-sunrise)',
};
const phaseLabel = (p: string, t: ReturnType<typeof useI18n>['t']) => (PHASE_TONE[p] ?t(`phase_${p}` as DictKey) : p);

function CountUp({ to }: { to: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? to : 0);
  const [v, setV] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) { setV(to); return; }
    const c = animate(mv, to, { duration: 1.6, ease: [0.22, 1, 0.36, 1], onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [to, reduce, mv]);
  return <>{v.toLocaleString()}</>;
}

/** 移植前後白血球（對數刻度），資料來自 xiaolu.json 的 bloodCounts。 */
function WbcCurve() {
  const { lang } = useI18n();
  const reduce = useReducedMotion();
  const pts = seed.bloodCounts.series;
  const W = 320, H = 120, P = 14;
  const days = pts.map((p) => p.day);
  const minD = Math.min(...days), maxD = Math.max(...days);
  const x = (d: number) => P + ((d - minD) / (maxD - minD)) * (W - 2 * P);
  const y = (v: number) => H - P - ((Math.log10(Math.max(v, 10)) - 1) / (4 - 1)) * (H - 2 * P);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.wbc).toFixed(1)}`).join(' ');
  const low = pts.reduce((a, b) => (b.wbc < a.wbc ? b : a));
  const last = pts[pts.length - 1]!;
  return (
    <figure className="wl-wbc">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={lang === 'en' ? `WBC fell to ${low.wbc} and recovered to ${last.wbc}/µL by D+${last.day}` : `白血球最低到 ${low.wbc}，D+${last.day} 回到 ${last.wbc}/µL`}>
        <line x1={x(0)} x2={x(0)} y1={P / 2} y2={H - P / 2} className="wl-wbc-d0" />
        <path d={d} className={`wl-wbc-line ${reduce ? '' : 'draw'}`} pathLength={1} />
        <circle cx={x(low.day)} cy={y(low.wbc)} r="4" className="wl-wbc-low" />
        <circle cx={x(last.day)} cy={y(last.wbc)} r="5" className="wl-wbc-last" />
        <text x={x(0) + 4} y={P} className="wl-wbc-label">D0</text>
        <text x={x(low.day)} y={y(low.wbc) - 8} textAnchor="middle" className="wl-wbc-label">{low.wbc}</text>
        <text x={x(last.day) - 6} y={y(last.wbc) + 18} textAnchor="end" className="wl-wbc-label">{last.wbc.toLocaleString()}</text>
      </svg>
      <figcaption className="wl-small wl-muted">{lang === 'en' ? 'White cells around the transplant (WBC /µL, log scale)' : '移植前後的白血球（/µL，對數刻度）'}</figcaption>
    </figure>
  );
}

export default function Journey() {
  const { t, lang } = useI18n();
  const s = useSession();
  const cid = s.circle?.id ?? DEMO_CIRCLE_ID;
  const tl = useAsync(() => api.timeline(cid), [cid, lang]);
  const [open, setOpen] = useState<TimelineEvent | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: listRef, offset: ['start 75%', 'end 60%'] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });
  const glowTop = useTransform(progress, (p) => `${p * 100}%`);

  if (tl.loading && !tl.data) return <Loading />;
  if (tl.error || !tl.data) return <ErrorNote onRetry={tl.reload} />;

  const events = [...tl.data].sort((a, b) => a.date.localeCompare(b.date));
  const start = events[0]?.date ?? DIAGNOSED_ON;
  const dayOf = (d: string) => Math.round((new Date(d).getTime() - new Date(start).getTime()) / 86_400_000) + 1;
  const title = (e: TimelineEvent) => (lang === 'en' ? e.titleEn ?? e.title : e.titleZh ?? e.title);
  const detail = (e: TimelineEvent) => (lang === 'en' ? e.detailEn ?? e.detail : e.detailZh ?? e.detail);
  const phases = [...new Set(events.map((e) => e.phase))];
  const fmtMonth = (d: string) => new Date(d).toLocaleDateString(lang, { year: 'numeric', month: 'long' });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString(lang, { month: 'short', day: 'numeric' });
  const fmtFull = (d: string) => new Date(d).toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' });
  // 重生日：移植當天（D0）。以時間軸上與 bloodCounts.transplantDay0 同日的移植事件為準。
  // 一般帳號在引導時填的移植日會寫成標題含「D0」的移植事件（lib/stage.ts）。
  const d0 = events.find((e) => e.phase === 'transplant' && (e.date === seed.bloodCounts.transplantDay0 || /\bD0\b/.test(e.title))) ?? null;
  const sinceD0 = d0 ? Math.max(0, Math.floor((Date.now() - new Date(`${d0.date}T00:00:00`).getTime()) / 86_400_000)) : 0;

  return (
    <Page className="wl-journey">
      <PageHeader title={t('journeyTitle')} lead={t('journeyLead')} />

      {events.length > 0 && <motion.section className="wl-journey-hero" variants={rise} aria-label={t('journeySince')}>
        <div className="wl-journey-sun" aria-hidden="true" />
        {d0 && <>
          <p className="wl-journey-kicker">{t('journeySinceTx')}</p>
          <p className="wl-journey-count"><span className="wl-journey-num"><CountUp to={sinceD0} /></span><span>{lang === 'en' ? ' days' : ' 天'}</span></p>
          <p className="wl-journey-d0"><span className="wl-journey-badge">D+{sinceD0}</span> {fmtFull(d0.date)} · {title(d0)}</p>
          <p className="wl-small wl-muted">{t('journeyRebirth')}</p>
        </>}
        <p className={d0 ? 'wl-journey-sub' : 'wl-muted'}>{d0 ? <><strong>{daysSince(start).toLocaleString()}</strong>{lang === 'en' ? ' days ' : ' 天 · '}</> : null}{t('journeySince')} · {d0 ? fmtFull(start) : fmtDate(start)}</p>
        <ul className="wl-phase-legend">
          {phases.map((p) => <li key={p} style={{ ['--tone' as string]: PHASE_TONE[p] ?? 'var(--wl-sunrise)' }}>{phaseLabel(p, t)}</li>)}
        </ul>
      </motion.section>}

      <div className="wl-tl-wrap">
        <div className="wl-tl-rail" aria-hidden="true">
          <motion.div className="wl-tl-fill" style={{ scaleY: progress }} />
          <motion.div className="wl-tl-spark" style={{ top: glowTop }} />
        </div>
        <ol className="wl-tl" ref={listRef}>
          {events.map((e, i) => {
            const prev = events[i - 1];
            const newMonth = !prev || prev.date.slice(0, 7) !== e.date.slice(0, 7);
            const tone = PHASE_TONE[e.phase] ?? 'var(--wl-sunrise)';
            return (
              <li key={e.id ?? e.date + i} className="wl-tl-item" data-side={i % 2 ? 'right' : 'left'} style={{ ['--tone' as string]: tone }}>
                {newMonth && <p className="wl-tl-month">{fmtMonth(e.date)}</p>}
                <motion.span className="wl-tl-node" aria-hidden="true"
                  initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true, margin: '-15% 0px' }}
                  transition={{ type: 'spring', stiffness: 320, damping: 18 }} />
                <motion.button
                  className="wl-tl-card" onClick={() => setOpen(e)}
                  initial={{ opacity: 0, y: 28, x: i % 2 ? 16 : -16 }} whileInView={{ opacity: 1, y: 0, x: 0 }}
                  viewport={{ once: true, margin: '-12% 0px' }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  aria-haspopup="dialog"
                >
                  <span className="wl-tl-meta">
                    <span className="wl-tl-phase">{phaseLabel(e.phase, t)}</span>
                    <time dateTime={e.date}>{fmtDate(e.date)} · {t('dayN', { n: dayOf(e.date) })}</time>
                  </span>
                  <span className="wl-tl-title">{title(e)}</span>
                  <span className="wl-tl-detail">{detail(e)}</span>
                  <ChevronRight className="wl-tl-chev" size={18} aria-hidden="true" />
                </motion.button>
              </li>
            );
          })}
        </ol>
        <motion.div className="wl-tl-end" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
          <Sunrise size={28} aria-hidden="true" />
          <p>{t('journeyEnd')}</p>
        </motion.div>
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? title(open) : ''} tone={open ? PHASE_TONE[open.phase] : undefined}>
        {open && (
          <div className="wl-tl-sheet">
            <p className="wl-tl-sheet-meta">
              <span className="wl-tl-phase">{phaseLabel(open.phase, t)}</span>
              <time dateTime={open.date}>{new Date(open.date).toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' })}</time>
            </p>
            <p className="wl-tl-sheet-day">{t('dayN', { n: dayOf(open.date) })}</p>
            <p className="wl-tl-sheet-detail">{detail(open)}</p>
            {(open.phase === 'transplant' || open.phase === 'engraftment') && <><ReferenceBadge /><WbcCurve /></>}
          </div>
        )}
      </Sheet>
    </Page>
  );
}
