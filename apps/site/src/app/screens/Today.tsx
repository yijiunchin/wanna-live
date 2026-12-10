import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlarmClock, ArrowRight, Bot, CalendarClock, Check, FlaskConical, HeartHandshake, MessageCircleHeart, Phone, Pill,
  ShieldAlert, Siren, Utensils,
} from 'lucide-react';
import { seed } from '@wannalive/care';
import { useI18n, type DictKey } from '../i18n';
import { api, type Overview, type ScheduleItem } from '../lib/api';
import { DEMO_CIRCLE_ID, DIAGNOSED_ON } from '../lib/offline';
import { href, navigate } from '../lib/router';
import { useAsync, useSession } from '../lib/session';
import { loadStage } from '../lib/stage';
import { Card, ErrorNote, Page, Sheet, rise } from '../components/ui';
import { WallCard } from './Wall';
import { StageNextCard } from '../components/StageSetup';
import DocLink from '../components/DocLink';
import ReferenceBadge from '../components/ReferenceBadge';
import { currentMenu, fetchMenu, mealFor, type Meal, type Slot } from '../features/health/nutrition/plan';
import { radioKeys } from '../lib/a11y';

export const MOODS = ['😄', '🙂', '😐', '😟', '😣'];

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** 從某一天（含當天）到今天是第幾天。用本地日曆日相減，不受時區與日光節約時間影響。 */
export const daysSince = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const now = new Date();
  const diff = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 86_400_000);
  return Math.max(1, diff + 1);
};

const KIND_ICON = { med: Pill, meal: Utensils, appointment: CalendarClock } as const;
const KIND_TONE = { med: 'var(--wl-sunrise)', meal: 'var(--wl-leaf)', appointment: 'var(--wl-sky)' } as const;

const SLOTS: Slot[] = ['breakfast', 'lunch', 'snack', 'dinner'];
/** 排程裡的餐點項目屬於哪一餐：伺服器帶 slot，離線示範的 id 是 meal-<slot>。 */
const slotOf = (i: ScheduleItem): Slot | undefined => {
  const raw = (i as ScheduleItem & { slot?: string }).slot ?? /^meal-([a-z]+)/.exec(i.id)?.[1];
  return SLOTS.find((x) => x === raw);
};

/** 今天的菜單：使用者自訂的優先，否則用營養頁的建議菜單（含高蛋白補品）。 */
function useMenu(cid: string, date: string): Meal[] {
  const [menu, setMenu] = useState<Meal[]>(() => currentMenu(cid));
  useEffect(() => {
    let alive = true;
    setMenu(currentMenu(cid));
    void fetchMenu(cid, date).then((m) => { if (alive && m) setMenu(m); });
    return () => { alive = false; };
  }, [cid, date]);
  return menu;
}

/** 餐點項目補上菜名；離線示範的標題「早餐：…」只留餐別。 */
function withDishes(items: ScheduleItem[], menu: Meal[], en: boolean): (ScheduleItem & { dishes?: string })[] {
  return items.map((i) => {
    if (i.kind !== 'meal') return i;
    const slot = slotOf(i);
    const m = slot ? mealFor(menu, slot, i.time) : undefined;
    if (!m?.dishes.length) return i;
    return { ...i, title: i.title.split(/：|: /)[0]!, dishes: m.dishes.map((x) => (en ? x.en : x.zh)).join(en ? ', ' : '、') };
  });
}

type TodayData = [Awaited<ReturnType<typeof api.overview>>, Awaited<ReturnType<typeof api.schedule>> | null];

function readCache<T>(key: string): T | undefined {
  try { const v = sessionStorage.getItem(key); return v ? (JSON.parse(v) as T) : undefined; } catch { return undefined; }
}
function writeCache(key: string, v: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify(v)); } catch { /* 空間不足就不快取 */ }
}

/** 第一次載入時的骨架：先把頁面版型畫出來，資料到了再換上。 */
function TodaySkeleton() {
  const { t, lang } = useI18n();
  const s = useSession();
  const h = new Date().getHours();
  return (
    <Page className="wl-today">
      <section className="wl-hero">
        <div className="wl-hero-glow" aria-hidden="true" />
        <h1>{t(h < 11 ? 'goodMorning' : h < 18 ? 'goodAfternoon' : 'goodEvening')}{lang === 'en' ? ', ' : '，'}{s.user.displayName}</h1>
        <p className="wl-skel wl-skel-line" aria-hidden="true" />
      </section>
      <p className="wl-visually-hidden" role="status">{t('loading')}</p>
      <div className="wl-grid" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="wl-card wl-skel-card">
            <span className="wl-skel wl-skel-title" />
            <span className="wl-skel wl-skel-line" />
            <span className="wl-skel wl-skel-line short" />
          </div>
        ))}
      </div>
    </Page>
  );
}

export default function Today() {
  const { t, lang } = useI18n();
  const s = useSession();
  const cid = s.circle?.id ?? DEMO_CIRCLE_ID;
  const date = todayISO();
  const cacheKey = `wl-today-cache:${cid}:${date}:${lang}`;
  const data = useAsync(() => Promise.all([api.overview(cid), api.schedule(cid, date).catch(() => null)]), [cid, date, lang]);
  const [redOpen, setRedOpen] = useState(false);
  const menu = useMenu(cid, date);
  // 先顯示上次的資料（同一天、同一個照護圈），背景再更新；第一次載入則先畫骨架。
  const cached = useMemo(() => readCache<TodayData>(cacheKey), [cacheKey]);
  useEffect(() => { if (data.data) writeCache(cacheKey, data.data); }, [cacheKey, data.data]);
  const view = data.data ?? cached;

  if (!view && data.error) return <ErrorNote onRetry={data.reload} />;
  if (!view) return <TodaySkeleton />;
  const [ov, sched] = view;
  // 不論來自排程 API 或總覽，都先依時間排序：「下一件事」取的是現在之後的第一筆
  const items = withDishes([...(sched?.items ?? [...(ov.today?.meds ?? []), ...(ov.today?.meals ?? []), ...(ov.today?.appointments ?? [])])]
    .sort((a, b) => a.time.localeCompare(b.time)), menu, lang === 'en');

  const role = s.role;
  const h = new Date().getHours();
  const greet = t(h < 11 ? 'goodMorning' : h < 18 ? 'goodAfternoon' : 'goodEvening');
  const alias = (lang === 'en' ? ov.patient?.aliasEn : ov.patient?.alias) || (lang === 'en' ? 'Lu' : '小盧');
  const diagnosedOn = ov.patient?.diagnosedOn ?? (s.circle?.id === DEMO_CIRCLE_ID ? DIAGNOSED_ON : undefined);
  const dayN = diagnosedOn ? daysSince(diagnosedOn) : null;
  // 移植日（D0）：使用者設定的階段優先，示範圈用小盧的 D0。天數與「歷程」頁的 D+N 一致。
  const txOn = loadStage(s.user.id)?.transplantOn ?? (s.circle?.id === DEMO_CIRCLE_ID ? seed.bloodCounts.transplantDay0 : undefined);
  const txN = txOn && txOn <= date ? Math.round((Date.parse(date) - Date.parse(txOn)) / 86_400_000) : null;
  const heroLine: Record<string, string> = {
    patient: t('patientHero'), family: t('familyHero'), friend: t('friendHero'),
    case_manager: t('cmHero'), doctor: t('doctorHero'), caregiver: t('caregiverHero'),
  };
  const showSchedule = role !== 'friend' && role !== 'doctor';
  const showRedFlag = ['patient', 'family', 'caregiver'].includes(role);

  return (
    <Page className="wl-today">
      <motion.section className="wl-hero" variants={rise}>
        <div className="wl-hero-glow" aria-hidden="true" />
        {dayN !== null && <p className="wl-eyebrow">{txN !== null ? t('dayOfJourneyTx', { tx: txN, n: dayN }) : t('dayOfJourney', { n: dayN })}</p>}
        <h1>{greet}{lang === 'en' ? ', ' : '，'}{s.user.displayName}</h1>
        <p className="wl-hero-line">{heroLine[role]}</p>
        <DocLink />
        {showRedFlag && (
          <button type="button" className="wl-btn wl-btn-alert" onClick={() => setRedOpen(true)}>
            <Siren size={18} aria-hidden="true" />{t('redFlagBtn')}
          </button>
        )}
      </motion.section>

      <StageNextCard />

      <div className="wl-grid">
        {role === 'family' && <FamilyNudge ov={ov} alias={alias} />}
        {role === 'case_manager' && <CaseloadCard ov={ov} items={items} alias={alias} />}
        {role === 'doctor' && <DoctorCard ov={ov} />}
        {showSchedule && <NextUp items={items} />}
        {s.can('mood') && <MoodCard ov={ov} cid={cid} editable={role === 'patient'} alias={alias} />}
        {showSchedule && <ScheduleCard items={items} canLog={role === 'patient' || role === 'caregiver'} />}
        {s.can('wall') && <WallHighlights ov={ov} />}
      </div>

      <RedFlagSheet open={redOpen} onClose={() => setRedOpen(false)} />
    </Page>
  );
}

function NextUp({ items }: { items: (ScheduleItem & { dishes?: string })[] }) {
  const { t } = useI18n();
  const now = nowHHMM();
  const next = items.find((i) => i.time >= now && i.status !== 'taken');
  const Icon = next ? KIND_ICON[next.kind] : AlarmClock;
  return (
    <Card className="wl-nextup" tone={next ? KIND_TONE[next.kind] : 'var(--wl-leaf)'} aria-labelledby="next-h">
      <h2 id="next-h" className="wl-card-title"><AlarmClock size={18} aria-hidden="true" />{t('nextUp')}</h2>
      {next ? (
        <div className="wl-nextup-body">
          <span className="wl-nextup-time">{next.time}</span>
          <span className="wl-tint-icon"><Icon size={22} aria-hidden="true" /></span>
          <div>
            <p className="wl-strong">{next.title}</p>
            {next.dishes && <p className="wl-muted wl-sched-dishes">{next.dishes}</p>}
            {next.detail && <p className="wl-muted">{next.detail}</p>}
          </div>
        </div>
      ) : <p className="wl-muted">{t('nothingNext')}</p>}
    </Card>
  );
}

function ScheduleCard({ items, canLog }: { items: (ScheduleItem & { dishes?: string })[]; canLog: boolean }) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [status, setStatus] = useState<Record<string, string>>({});
  const now = nowHHMM();
  const take = async (i: ScheduleItem) => {
    if (!i.medicationId || !i.scheduledAt) return;
    setStatus((s) => ({ ...s, [i.id]: 'taken' }));
    try { await api.logDose(i.medicationId, { scheduledAt: i.scheduledAt, status: 'taken' }); } catch { setStatus((s) => ({ ...s, [i.id]: '' })); }
  };
  return (
    <Card className="wl-schedule wl-span2" aria-labelledby="sched-h">
      <h2 id="sched-h" className="wl-card-title"><CalendarClock size={18} aria-hidden="true" />{t('todaySchedule')}</h2>
      {items.length === 0 ? <p className="wl-muted">{t('noSchedule')}</p> : (
        <ol className="wl-sched-list">
          {items.map((i, idx) => {
            const Icon = KIND_ICON[i.kind] ?? Pill;
            const done = (status[i.id] ?? i.status) === 'taken';
            const past = i.time < now;
            return (
              <motion.li key={i.id} className="wl-sched-item" data-past={past} data-done={done}
                style={{ ['--tone' as string]: KIND_TONE[i.kind] }}
                initial={reduce ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + idx * 0.035, duration: 0.4 }}>
                <span className="wl-sched-time">{i.time}</span>
                <span className="wl-sched-dot" aria-hidden="true"><Icon size={14} /></span>
                <div className="wl-sched-text">
                  <span className="wl-sched-kind">{t(`kind_${i.kind}` as DictKey)}</span>
                  <span className="wl-strong">{i.title}</span>
                  {i.dishes && <span className="wl-muted wl-small wl-sched-dishes">{i.dishes}</span>}
                  {i.detail && <span className="wl-muted wl-small">{i.detail}</span>}
                </div>
                {i.kind === 'med' && canLog && (
                  <button type="button" className="wl-take" data-on={done} onClick={() => take(i)} disabled={done}
                    aria-label={done ? `${i.title} ✓` : `${i.title}`} aria-pressed={done}>
                    <Check size={16} aria-hidden="true" />
                  </button>
                )}
              </motion.li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

export function MoodCard({ ov, cid, editable, alias }: { ov: Overview; cid: string; editable: boolean; alias: string }) {
  const { t, lang } = useI18n();
  const reduce = useReducedMotion();
  const [picked, setPicked] = useState<number | null>(null);
  const trend = (ov.moodTrend ?? []).slice(-7);
  const pick = async (sev: number) => {
    setPicked(sev);
    try { await api.logSymptom(cid, { kind: 'mood', severity: sev }); } catch {}
  };
  return (
    <Card className="wl-mood" tone="var(--wl-gold)" aria-labelledby="mood-h">
      <h2 id="mood-h" className="wl-card-title">
        <MessageCircleHeart size={18} aria-hidden="true" />
        {editable ? t('moodTitle') : lang === 'en' ? `${alias}'s mood` : `${alias}的心情`}
      </h2>
      {editable && (
        <>
          <div className="wl-mood-row" role="radiogroup" onKeyDown={radioKeys} aria-label={t('moodTitle')}>
            {MOODS.map((m, i) => (
              <motion.button key={m} role="radio" aria-checked={picked === i} aria-label={t(`mood${i}` as DictKey)}
                className="wl-mood-btn" data-on={picked === i} onClick={() => pick(i)}
                whileTap={reduce ? undefined : { scale: 0.85 }} whileHover={reduce ? undefined : { y: -3 }}>
                <span aria-hidden="true">{m}</span>
                <span className="wl-mood-label">{t(`mood${i}` as DictKey)}</span>
              </motion.button>
            ))}
          </div>
          <AnimatePresence>
            {picked !== null && (
              <motion.p className="wl-mood-saved" role="status" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0 }}>
                {t('moodSaved')}
              </motion.p>
            )}
          </AnimatePresence>
        </>
      )}
      {trend.length > 0 && (
        <div className="wl-mood-trend">
          <span className="wl-sr">{t('cmMood')}</span>
          {trend.map((p, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed seven-day window, read only
            <motion.div key={i} className="wl-mood-bar" title={new Date(p.date).toLocaleDateString(lang)}
              initial={reduce ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.2 + i * 0.05, duration: 0.5 }}
              style={{ ['--h' as string]: `${(5 - p.severity) * 18 + 10}%` }}>
              <span aria-hidden="true">{MOODS[Math.min(4, Math.max(0, p.severity))]}</span>
              <span className="wl-sr">{t(`mood${Math.min(4, Math.max(0, p.severity))}` as DictKey)}</span>
            </motion.div>
          ))}
        </div>
      )}
    </Card>
  );
}

function FamilyNudge({ ov, alias }: { ov: Overview; alias: string }) {
  const { t } = useI18n();
  const nudge = ov.nudges?.[0]?.text;
  return (
    <Card className="wl-nudge wl-span2" tone="var(--wl-rose)" aria-labelledby="nudge-h">
      <div className="wl-nudge-icon" aria-hidden="true"><HeartHandshake size={28} /></div>
      <div>
        <h2 id="nudge-h" className="wl-card-title-plain">{t('familyNudgeTitle')}</h2>
        {nudge && <p className="wl-strong">{nudge}</p>}
        <p className="wl-muted">{t('familyNudgeBody')}</p>
        <a className="wl-btn wl-btn-rose" href={href('/wall')}>{t('familyNudgeBtn')}<ArrowRight size={16} aria-hidden="true" /></a>
      </div>
      <span className="wl-sr">{alias}</span>
    </Card>
  );
}

function CaseloadCard({ ov, items, alias }: { ov: Overview; items: ScheduleItem[]; alias: string }) {
  const { t } = useI18n();
  const meds = items.filter((i) => i.kind === 'med');
  const taken = meds.filter((m) => m.status === 'taken').length;
  const lab = ov.latestLabs;
  const lastMood = ov.moodTrend?.[ov.moodTrend.length - 1];
  return (
    <Card className="wl-caseload wl-span2" tone="var(--wl-sky)" aria-labelledby="cl-h">
      <div className="wl-caseload-head">
        <h2 id="cl-h" className="wl-card-title"><ShieldAlert size={18} aria-hidden="true" />{t('cmCaseload')} · {alias}</h2>
        {(ov.patient?.diagnosis || ov.patient?.status) && (
          <span className="wl-pill">
            {[ov.patient?.diagnosis, ov.patient?.status ? t(`phase_${ov.patient.status}` as DictKey) : null].filter(Boolean).join(' · ')}
          </span>
        )}
      </div>
      <dl className="wl-stats">
        <div><dt>{t('cmMeds')}</dt><dd>{taken}/{meds.length}</dd></div>
        <div><dt>{t('cmMood')}</dt><dd>{lastMood ? MOODS[Math.min(4, Math.max(0, lastMood.severity))] : '—'}</dd></div>
        {lab && <div><dt>{t('cmLabs')}</dt><dd>WBC {lab.wbc.toLocaleString()}</dd></div>}
      </dl>
      <button type="button" className="wl-btn wl-btn-primary" onClick={() => navigate('/ai/brief')}>
        <Bot size={18} aria-hidden="true" />{t('cmBriefingBtn')}
      </button>
    </Card>
  );
}

function DoctorCard({ ov }: { ov: Overview }) {
  const { t, lang } = useI18n();
  const reactions = seed.allergyEvents.filter((e) => 'symptomsZh' in e);
  const lab = ov.latestLabs;
  return (
    <Card className="wl-doctor wl-span2" tone="var(--wl-leaf)" aria-labelledby="dr-h">
      <h2 id="dr-h" className="wl-card-title"><ShieldAlert size={18} aria-hidden="true" />{t('doctorAllergy')}</h2>
      <p className="wl-strong">{t('doctorAllergyBody')}</p>
      <ReferenceBadge />
      <ul className="wl-allergy-mini">
        {reactions.map((r) => (
          <li key={r.date}><time>{r.date}</time><span>{lang === 'en' ? (r as { symptomsEn?: string }).symptomsEn : (r as { symptomsZh?: string }).symptomsZh}</span></li>
        ))}
      </ul>
      {lab && <p className="wl-muted"><FlaskConical size={14} aria-hidden="true" /> WBC {lab.wbc.toLocaleString()} · Hb {lab.hb} · PLT {lab.plt.toLocaleString()}{lab.dayOffset != null ? ` (D+${lab.dayOffset})` : ''}</p>}
      <div className="wl-row">
        <a className="wl-btn wl-btn-primary" href={href('/allergy')}>{t('doctorAllergyBtn')}</a>
        <a className="wl-btn wl-btn-ghost" href={href('/labs')}><FlaskConical size={16} aria-hidden="true" />{t('doctorLabsBtn')}</a>
        <a className="wl-btn wl-btn-ghost" href={href('/journey')}><CalendarClock size={16} aria-hidden="true" />{t('nav_journey')}</a>
        <a className="wl-btn wl-btn-ghost" href={href('/meds')}><Pill size={16} aria-hidden="true" />{t('nav_meds')}</a>
      </div>
    </Card>
  );
}

function WallHighlights({ ov }: { ov: Overview }) {
  const { t } = useI18n();
  const posts = ov.wallHighlights ?? [];
  if (!posts.length) return null;
  return (
    <Card className="wl-wallhi wl-span2" tone="var(--wl-rose)" aria-labelledby="wh-h">
      <div className="wl-card-head">
        <h2 id="wh-h" className="wl-card-title"><MessageCircleHeart size={18} aria-hidden="true" />{t('wallHighlights')}</h2>
        <a href={href('/wall')} className="wl-link">{t('seeAll')}<ArrowRight size={14} aria-hidden="true" /></a>
      </div>
      <div className="wl-wallhi-list">
        {posts.slice(0, 3).map((p, i) => <WallCard key={p.id} post={p} index={i} compact />)}
      </div>
    </Card>
  );
}

export function RedFlagSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  const er = useMemo(() => seed.redFlags.filter((r) => r.level === 'er'), []);
  const tell = useMemo(() => seed.redFlags.filter((r) => r.level !== 'er'), []);
  return (
    <Sheet open={open} onClose={onClose} title={t('redFlagTitle')} tone="var(--wl-alert)">
      <ul className="wl-redflags">
        {er.map((r) => <li key={r.zh}><Siren size={18} aria-hidden="true" />{lang === 'en' ? r.en : r.zh}</li>)}
      </ul>
      <a className="wl-btn wl-btn-alert wl-btn-block" href="tel:119"><Phone size={18} aria-hidden="true" />{t('redFlagCall')}</a>
      <p className="wl-muted wl-center">{t('redFlagNote')}</p>
      <h3 className="wl-subhead">{t('redFlagTell')}</h3>
      <ul className="wl-redflags soft">
        {tell.map((r) => <li key={r.zh}>{lang === 'en' ? r.en : r.zh}</li>)}
      </ul>
    </Sheet>
  );
}
