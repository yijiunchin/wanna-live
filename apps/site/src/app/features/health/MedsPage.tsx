import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlarmClockOff, Check, Clock, Droplets, Eye, Flame, Hand, Moon, Pill, Sun, Sunrise, Timer } from 'lucide-react';
import { apiGet, apiPost, loadLocal, saveLocal, todayISO, type Lang } from './shared/api';
import { Card, OfflineNote, Page, PageHero, SectionTitle, SourceTag, ui } from './shared/ui';
import { MissedDoseHelper } from './meds/MissedDoseHelper';
import { SEED_MEDS, buildSlots, freqLabel, normalizeMeds, routeLabel, rulesFor, scheduledISO, type Med, type Slot } from './meds/data';
import s from './meds/meds.module.css';
import ReferenceBadge from '../../components/ReferenceBadge';
import TodayRegimen from './meds/TodayRegimen';

type Status = 'taken' | 'missed' | 'skipped';
type DoseState = Record<string, { status: Status; at: string }>;

const T = {
  'zh-TW': {
    eyebrow: '用藥',
    title: '今天的藥',
    lead: '照時間一顆一顆打勾。忘了吃也別慌，下面有一步一步的小幫手。',
    progress: (d: number, n: number) => `${d} / ${n} 已完成`,
    allDone: '今天的藥都吃完了，辛苦了！',
    streak: (n: number) => (n > 0 ? `連續 ${n} 天按時吃完` : '今天吃完，就是連續第 1 天'),
    morning: '早上',
    noon: '中午',
    evening: '晚上',
    tapTaken: '點一下標記已吃',
    taken: (at: string) => (at ? `${at} 吃了` : '已吃'),
    missed: '這次沒吃',
    skip: '這次略過',
    skipped: '這次略過了（例如醫師交代先停一次）',
    undo: '取消',
    forgot: '我忘了吃',
    prnTitle: '需要時才用',
    prnHint: '不舒服的時候才用，不用每天吃。',
    prnUse: '現在用一次',
    prnLog: (n: number) => (n ? `今天用了 ${n} 次` : '今天還沒用'),
    cardsTitle: '每一顆藥在做什麼',
    cardsHint: '用白話說明，詳細仍以藥袋與藥師說明為準。',
    rule: { spacing: '間隔提醒', timing: '時間提醒' } as Record<string, string>,
    disclaimer: 'WannaLive 只幫忙記錄與提醒，不會更改劑量。任何調整都請先問醫師或藥師。',
  },
  en: {
    eyebrow: 'Medicines',
    title: 'Today\'s doses',
    lead: 'Tick them off one by one. Forgot one? Don\'t panic — the helper below walks you through it.',
    progress: (d: number, n: number) => `${d} / ${n} done`,
    allDone: 'All of today\'s doses are done. Well done!',
    streak: (n: number) => (n > 0 ? `${n}-day streak of complete days` : 'Finish today to start a streak'),
    morning: 'Morning',
    noon: 'Midday',
    evening: 'Evening',
    tapTaken: 'Tap to mark as taken',
    taken: (at: string) => (at ? `Taken at ${at}` : 'Taken'),
    missed: 'Missed this time',
    skip: 'Skip this dose',
    skipped: 'Skipped this time (for example, the doctor said to hold it)',
    undo: 'Undo',
    forgot: 'I forgot a dose',
    prnTitle: 'Only when needed',
    prnHint: 'Use only when you feel unwell, not every day.',
    prnUse: 'Use one now',
    prnLog: (n: number) => (n ? `Used ${n} time${n === 1 ? '' : 's'} today` : 'Not used today'),
    cardsTitle: 'What each medicine does',
    cardsHint: 'In plain words. The pharmacy label and pharmacist have the final say.',
    rule: { spacing: 'Spacing', timing: 'Timing' } as Record<string, string>,
    disclaimer: 'WannaLive only records and reminds. It never changes doses — always ask your doctor or pharmacist first.',
  },
} as const;

function hhmm(d = new Date()) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function periodOf(time: string): 'morning' | 'noon' | 'evening' {
  const h = Number(time.slice(0, 2));
  if (h < 11) return 'morning';
  if (h < 17) return 'noon';
  return 'evening';
}

function computeStreak(done: string[], today: string, todayComplete: boolean): number {
  const set = new Set(done);
  let n = todayComplete ? 1 : 0;
  const d = new Date(`${today}T12:00:00`);
  for (;;) {
    d.setDate(d.getDate() - 1);
    if (set.has(todayISO(d))) n++;
    else break;
  }
  return n;
}

function RouteIcon({ route }: { route: string }) {
  if (route === 'eye') return <Eye size={18} />;
  if (route === 'oral-dispersible') return <Droplets size={18} />;
  return <Pill size={18} />;
}

function Burst() {
  const dots = Array.from({ length: 10 });
  return (
    <span className={s.burst} aria-hidden>
      {dots.map((_, i) => {
        const a = (i / dots.length) * Math.PI * 2;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed decorative dots, never reordered
          <motion.span key={i}
            className={s.burstDot}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(a) * 34, y: Math.sin(a) * 34, opacity: 0, scale: 0.4 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
          />
        );
      })}
    </span>
  );
}

function Ring({ value }: { value: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const reduce = useReducedMotion();
  return (
    <svg viewBox="0 0 72 72" className={s.ring} aria-hidden>
      <circle cx="36" cy="36" r={r} className={s.ringTrack} />
      <motion.circle
        cx="36"
        cy="36"
        r={r}
        className={s.ringBar}
        strokeDasharray={c}
        initial={false}
        animate={{ strokeDashoffset: c * (1 - value) }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 80, damping: 18 }}
      />
    </svg>
  );
}

export default function MedsPage({ circleId, lang }: { circleId: string; lang: 'zh-TW' | 'en' }) {
  const t = T[lang];
  const reduce = useReducedMotion();
  const date = todayISO();
  const storeKey = `wl-meds-${circleId}-${date}`;
  const streakKey = `wl-meds-streak-${circleId}`;
  const prnKey = `wl-meds-prn-${circleId}-${date}`;

  const [meds, setMeds] = useState<Med[]>(SEED_MEDS);
  const [offline, setOffline] = useState(false);
  const [doses, setDoses] = useState<DoseState>({});
  const [prnLog, setPrnLog] = useState<Record<string, string[]>>({});
  const [doneDays, setDoneDays] = useState<string[]>([]);
  const [justTaken, setJustTaken] = useState<string | null>(null);
  const [helper, setHelper] = useState<{ medId: string; time: string } | null | false>(false);
  const [reloadKey, setReloadKey] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reloadKey is the trigger for the retry button
  useEffect(() => {
    setDoses(loadLocal<DoseState>(storeKey, {}));
    setPrnLog(loadLocal<Record<string, string[]>>(prnKey, {}));
    setDoneDays(loadLocal<string[]>(streakKey, []));
    let alive = true;
    Promise.all([
      apiGet(`/circles/${encodeURIComponent(circleId)}/medications`),
      apiGet<{ items?: { kind: string; medicationId?: string; time: string; status?: Status | null }[] }>(
        `/circles/${encodeURIComponent(circleId)}/schedule?date=${date}`,
      ),
    ]).then(([json, sched]) => {
      if (!alive) return;
      if (json === null) {
        setOffline(true);
        return;
      }
      // 後端在線：以後端為準（即使是空清單），服藥時間與打勾狀態也取自後端 schedule。
      const list = normalizeMeds(json) ?? [];
      const medItems = (sched?.items ?? []).filter((i) => i.kind === 'med' && i.medicationId);
      const timesOf = new Map<string, string[]>();
      for (const it of medItems) timesOf.set(it.medicationId!, [...(timesOf.get(it.medicationId!) ?? []), it.time]);
      setMeds(list.map((m) => (!m.prn && timesOf.has(m.id) ? { ...m, times: [...new Set(timesOf.get(m.id))].sort() } : m)));
      const server: DoseState = {};
      for (const it of medItems) if (it.status) server[`${it.medicationId}@${it.time}`] = { status: it.status, at: '' };
      setDoses((prev) => {
        const next = { ...server };
        for (const [k, v] of Object.entries(prev)) if (next[k]) next[k] = { ...next[k]!, at: v.at };
        return next;
      });
    });
    return () => {
      alive = false;
    };
  }, [circleId, date, storeKey, prnKey, streakKey, reloadKey]);

  const slots = useMemo(() => buildSlots(meds), [meds]);
  const prnMeds = meds.filter((m) => m.prn);
  const doneCount = slots.filter((sl) => doses[sl.key]?.status === 'taken').length;
  const complete = slots.length > 0 && doneCount === slots.length;
  const streak = computeStreak(doneDays, date, complete);

  useEffect(() => {
    if (!complete || doneDays.includes(date)) return;
    const next = [...doneDays, date].slice(-120);
    setDoneDays(next);
    saveLocal(streakKey, next);
  }, [complete, date, doneDays, streakKey]);

  function record(medId: string, time: string, status: Status | null) {
    const key = `${medId}@${time}`;
    setDoses((prev) => {
      const next = { ...prev };
      if (status) next[key] = { status, at: hhmm() };
      else delete next[key];
      saveLocal(storeKey, next);
      return next;
    });
    if (status) {
      void apiPost(`/medications/${encodeURIComponent(medId)}/doses`, { scheduledAt: scheduledISO(date, time), status });
      if (status === 'taken') {
        setJustTaken(key);
        window.setTimeout(() => setJustTaken((k) => (k === key ? null : k)), 900);
        if ('vibrate' in navigator) navigator.vibrate?.(15);
      }
    }
  }

  function logPrn(med: Med) {
    const at = hhmm();
    setPrnLog((prev) => {
      const next = { ...prev, [med.id]: [...(prev[med.id] ?? []), at] };
      saveLocal(prnKey, next);
      return next;
    });
    void apiPost(`/medications/${encodeURIComponent(med.id)}/doses`, { scheduledAt: new Date().toISOString(), status: 'taken' });
  }

  function openHelper(v: { medId: string; time: string } | null) {
    setHelper(v);
    window.setTimeout(() => document.getElementById('wl-missed-helper')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }), 80);
  }

  const groups = (['morning', 'noon', 'evening'] as const)
    .map((p) => ({ p, items: slots.filter((sl) => periodOf(sl.time) === p) }))
    .filter((g) => g.items.length);
  const periodIcon = { morning: <Sunrise size={18} />, noon: <Sun size={18} />, evening: <Moon size={18} /> };

  return (
    <Page>
      <PageHero icon={<Pill size={26} />} eyebrow={t.eyebrow} title={t.title} lead={t.lead}>
        <div className={s.heroStats}>
          <div className={s.ringWrap}>
            <Ring value={slots.length ? doneCount / slots.length : 0} />
            <span className={s.ringLabel}>{slots.length ? Math.round((doneCount / slots.length) * 100) : 0}%</span>
          </div>
          <div>
            <p className={s.progressText}>{t.progress(doneCount, slots.length)}</p>
            <p className={s.streak}>
              <motion.span
                className={s.flame}
                animate={complete && !reduce ? { scale: [1, 1.25, 1] } : undefined}
                transition={{ duration: 0.8, repeat: complete ? 2 : 0 }}
              >
                <Flame size={16} aria-hidden />
              </motion.span>
              {t.streak(streak)}
            </p>
          </div>
        </div>
      </PageHero>

      <OfflineNote lang={lang} show={offline} />
      <ReferenceBadge show={meds === SEED_MEDS} />
      <TodayRegimen circleId={circleId} lang={lang} meds={meds} canSync={!offline} onSynced={() => setReloadKey((k) => k + 1)} />

      <AnimatePresence>
        {complete && (
          <motion.p className={s.celebrate} role="status" initial={reduce ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Sun size={18} aria-hidden /> {t.allDone}
          </motion.p>
        )}
      </AnimatePresence>

      {groups.map((g, gi) => (
        <Card key={g.p} delay={gi * 0.05} aria-label={t[g.p]}>
          <SectionTitle icon={periodIcon[g.p]}>{t[g.p]}</SectionTitle>
          <ul className={s.doseList}>
            {g.items.map((sl) => (
              <DoseRow
                key={sl.key}
                slot={sl}
                lang={lang}
                state={doses[sl.key]}
                burst={justTaken === sl.key && !reduce}
                onToggle={() => record(sl.med.id, sl.time, doses[sl.key] ? null : 'taken')}
                onForgot={() => openHelper({ medId: sl.med.id, time: sl.time })}
                onSkip={() => record(sl.med.id, sl.time, 'skipped')}
              />
            ))}
          </ul>
        </Card>
      ))}

      {meds.length === 0 && (
        <Card>
          <p className={ui.hint}>{lang === 'zh-TW' ? '照護圈裡還沒有用藥。請醫療團隊或家人把出院藥單加進來後，這裡就會出現每天的服藥時間。' : 'No medicines in this circle yet. Once the care team or family adds the discharge list, daily doses show up here.'}</p>
        </Card>
      )}
      {meds.length > 0 && <div className={s.forgotBar}>
        <button type="button" className={ui.btnSoft} onClick={() => (helper === false ? openHelper(null) : setHelper(false))} aria-expanded={helper !== false}>
          <AlarmClockOff size={18} aria-hidden /> {t.forgot}
        </button>
      </div>}

      <AnimatePresence>
        {helper !== false && (
          <MissedDoseHelper
            key={helper ? `${helper.medId}@${helper.time}` : 'blank'}
            lang={lang}
            meds={meds}
            date={date}
            initial={helper}
            onClose={() => setHelper(false)}
            onLog={(medId, time, status) => record(medId, time, status)}
          />
        )}
      </AnimatePresence>

      {prnMeds.length > 0 && (
        <Card aria-label={t.prnTitle}>
          <SectionTitle icon={<Hand size={18} />} hint={t.prnHint}>
            {t.prnTitle}
          </SectionTitle>
          <ul className={s.doseList}>
            {prnMeds.map((m) => (
              <li key={m.id} className={s.prnRow}>
                <div className={s.medIcon} aria-hidden>
                  <RouteIcon route={m.route} />
                </div>
                <div className={s.doseMain}>
                  <strong>{m.name}</strong> <span className={s.small}>{m.dose}</span>
                  <p className={s.small}>
                    {lang === 'zh-TW' ? m.purposeZh : m.purposeEn} · {t.prnLog(prnLog[m.id]?.length ?? 0)}
                  </p>
                </div>
                <button type="button" className={ui.btnGhost} onClick={() => logPrn(m)}>
                  {t.prnUse}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card aria-label={t.cardsTitle}>
        <SectionTitle icon={<Pill size={18} />} hint={t.cardsHint}>
          {t.cardsTitle}
        </SectionTitle>
        <div className={s.medGrid}>
          {meds.map((m, i) => (
            <MedCard key={m.id} med={m} lang={lang} index={i} ruleLabels={t.rule} />
          ))}
        </div>
        <p className={ui.disclaimer}>{t.disclaimer}</p>
      </Card>
    </Page>
  );
}

function DoseRow(props: { slot: Slot; lang: Lang; state?: { status: Status; at: string }; burst: boolean; onToggle: () => void; onForgot: () => void; onSkip: () => void }) {
  const t = T[props.lang];
  const { med, time } = props.slot;
  const taken = props.state?.status === 'taken';
  const missed = props.state && props.state.status !== 'taken';
  const reduce = useReducedMotion();
  return (
    <motion.li layout={!reduce} className={`${s.doseRow} ${taken ? s.doseTaken : ''} ${missed ? s.doseMissed : ''}`}>
      <button type="button"
        className={s.check}
        onClick={props.onToggle}
        aria-pressed={!!props.state}
        aria-label={`${med.name} ${time} — ${taken ? t.undo : t.tapTaken}`}
      >
        <AnimatePresence initial={false}>
          {taken && (
            <motion.span
              key="tick"
              className={s.checkInner}
              initial={reduce ? false : { scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={reduce ? undefined : { scale: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 22 }}
            >
              <Check size={22} strokeWidth={3} />
            </motion.span>
          )}
        </AnimatePresence>
        {props.burst && <Burst />}
      </button>
      <div className={s.doseMain}>
        <div className={s.doseTop}>
          <span className={s.time}>
            <Clock size={14} aria-hidden /> {time}
          </span>
          <strong className={s.medName}>{med.name}</strong>
          <span className={s.small}>{med.dose}</span>
        </div>
        <p className={s.small}>
          {taken ? t.taken(props.state!.at) : props.state?.status === 'skipped' ? t.skipped : missed ? t.missed : props.lang === 'zh-TW' ? med.purposeZh : med.purposeEn}
        </p>
      </div>
      {!props.state && (
        <span className={s.doseActions}>
          <button type="button" className={s.forgotLink} onClick={props.onForgot}>
            {t.forgot}
          </button>
          <button type="button" className={s.forgotLink} onClick={props.onSkip} aria-label={`${t.skip} (${med.name} ${time})`}>
            {t.skip}
          </button>
        </span>
      )}
    </motion.li>
  );
}

function MedCard({ med, lang, index, ruleLabels }: { med: Med; lang: Lang; index: number; ruleLabels: Record<string, string> }) {
  const reduce = useReducedMotion();
  const rules = rulesFor(med);
  const notes = lang === 'zh-TW' ? med.notesZh : med.notesEn;
  return (
    <motion.article
      className={s.medCard}
      initial={reduce ? false : { opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: Math.min(index * 0.04, 0.3) }}
    >
      <div className={s.medCardHead}>
        <div className={s.medIcon} aria-hidden>
          <RouteIcon route={med.route} />
        </div>
        <div>
          <h3>{med.name}</h3>
          <p className={s.small}>
            {med.generic} · {med.dose}
          </p>
        </div>
      </div>
      <p className={s.purpose}>{lang === 'zh-TW' ? med.purposeZh : med.purposeEn}</p>
      <p className={s.meta}>
        <Timer size={14} aria-hidden /> {freqLabel(med.frequency, lang)}
        {med.times.length > 0 && ` · ${med.times.join(' / ')}`}
      </p>
      <p className={s.meta}>{routeLabel(med.route, lang)}</p>
      {notes && <p className={s.note}>{notes}</p>}
      {rules.map((r) => (
        <div key={r.id} className={s.rule}>
          <span className={s.ruleKind}>{ruleLabels[r.kind] ?? r.kind}</span>
          <p>{lang === 'zh-TW' ? r.textZh : r.textEn}</p>
          <SourceTag>{r.source}</SourceTag>
        </div>
      ))}
    </motion.article>
  );
}
