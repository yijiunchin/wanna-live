import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Activity, BedDouble, CalendarSearch, Dna, Flag, Pill } from 'lucide-react';
import { seed } from '@wannalive/care';
import { useI18n } from '../i18n';
import { Page, PageHeader, rise } from '../components/ui';
import { regimenOn } from '../features/health/meds/regimen';
import ReferenceBadge from '../components/ReferenceBadge';
import { PHASE_TONE } from './Journey';

/** 歷史回顧：選一天或一段療程，看小盧那天的階段、住院、用藥、血球與事件。資料全部來自 xiaolu.json。 */
const DAY = 86_400_000;
const ts = (d: string) => Date.parse(`${d}T00:00:00Z`);
const DX = seed.timeline[0]!.date;
const D0 = seed.bloodCounts.transplantDay0;
const R = seed.labHistory.referenceRanges;
const FIRST = seed.labHistory.series[0]!.date;
const TODAY = new Date().toISOString().slice(0, 10);

const T = {
  'zh-TW': {
    title: '歷史回顧',
    lead: '選一天，或點一段療程，看看小盧那時候的狀況。',
    pick: '選日期',
    phases: '依療程跳轉',
    dayN: (n: number) => `確診第 ${n} 天`,
    dPlus: (n: number) => (n === 0 ? '移植日 D0' : n > 0 ? `移植後 D+${n}` : `移植前 D${n}`),
    stage: '當時的階段',
    stay: '住院狀態',
    inStay: (a: string, b: string, l: string) => `住院中（${a}～${b}，${l}）`,
    home: '不在住院期間',
    meds: '當天的口服藥',
    medsNone: '這天沒有門診口服藥紀錄。住院期間的藥由病房給；目前只整理了移植後出院（2026-04-07）以後的門診處方。',
    perDay: (n: number) => `每天 ${n}`,
    selfPay: '自費',
    labs: '最近一次血球',
    labsOn: (d: string, same: boolean) => (same ? `${d} 當天` : `${d}（這天之前最近的一次）`),
    labsNone: '這天之前還沒有抽血紀錄。',
    names: { wbc: '白血球', hb: '血紅素', plt: '血小板' },
    vs: { low: '偏低', high: '偏高', ok: '正常' },
    mol: '最近一次基因檢查',
    molNone: '這天之前還沒有基因檢查結果。',
    test: { 'BCR-ABL1': 'BCR-ABL1 癌細胞基因', STR: 'STR 捐贈者比對' } as Record<string, string>,
    result: { detected: '測得到', 'not-detected': '測不到', donor: '和捐贈者一致' } as Record<string, string>,
    events: '前後一週的事件',
    eventsNone: '前後一週沒有記下的事件。',
    source: '資料來自小盧的病歷、健保存摺與收據（已去識別化）',
  },
  en: {
    title: 'Look back',
    lead: 'Pick a day, or jump to a stage of treatment, to see how Lu was doing then.',
    pick: 'Date',
    phases: 'Jump to a stage',
    dayN: (n: number) => `Day ${n} since diagnosis`,
    dPlus: (n: number) => (n === 0 ? 'Transplant day D0' : n > 0 ? `D+${n} after transplant` : `D${n} before transplant`),
    stage: 'Stage at the time',
    stay: 'Hospital',
    inStay: (a: string, b: string, l: string) => `In hospital (${a} to ${b}, ${l})`,
    home: 'Not in hospital',
    meds: 'Oral medicines that day',
    medsNone: 'No outpatient oral medicines recorded for this day. The ward gives medicines during a stay, and only prescriptions from the post-transplant discharge (2026-04-07) onwards are included so far.',
    perDay: (n: number) => `${n} a day`,
    selfPay: 'self-paid',
    labs: 'Latest blood count',
    labsOn: (d: string, same: boolean) => (same ? `On ${d}` : `${d} (the closest draw before this day)`),
    labsNone: 'No blood draws before this day yet.',
    names: { wbc: 'White cells', hb: 'Haemoglobin', plt: 'Platelets' },
    vs: { low: 'Low', high: 'High', ok: 'Normal' },
    mol: 'Latest gene test',
    molNone: 'No gene test results before this day yet.',
    test: { 'BCR-ABL1': 'BCR-ABL1 leukaemia gene', STR: 'STR donor match' } as Record<string, string>,
    result: { detected: 'Detected', 'not-detected': 'Not detected', donor: 'Matches donor' } as Record<string, string>,
    events: 'Events within a week',
    eventsNone: 'Nothing recorded within a week.',
    source: "From Lu's de-identified records, NHI passbook and receipts",
  },
} as const;

type K = 'wbc' | 'hb' | 'plt';
const vs = (k: K, v: number) => (v < R[k].low ? 'low' : v > R[k].high ? 'high' : 'ok');

export default function History() {
  const { lang } = useI18n();
  const t = T[lang];
  const [date, setDate] = useState(TODAY);
  const x = ts(date);
  const view = useMemo(() => {
    const dayN = Math.floor((x - ts(DX)) / DAY) + 1;
    const dPlus = Math.round((x - ts(D0)) / DAY);
    const stage = [...seed.timeline].reverse().find((e) => e.phase !== 'event' && ts(e.date) <= x);
    const stay = seed.nhiUsage.inpatientStays.find((s) => ts(s.from) <= x && x <= ts(s.to));
    const lab = [...seed.labHistory.series].reverse().find((p) => ts(p.date) <= x);
    const mol = [...seed.labHistory.molecular].reverse().filter((m) => ts(m.date) <= x).slice(0, 2);
    const events = seed.timeline.filter((e) => Math.abs(ts(e.date) - x) <= 7 * DAY);
    return { dayN, dPlus, stage, stay, lab, mol, events, meds: regimenOn(date) };
  }, [date, x]);
  const title = (e: (typeof seed.timeline)[number]) => (lang === 'en' ? e.titleEn : e.titleZh);
  const fmt = (k: K, v: number) => (k === 'hb' ? v.toFixed(1) : v.toLocaleString());

  return (
    <Page className="wl-history">
      <PageHeader title={t.title} lead={t.lead} />
      <ReferenceBadge />

      <motion.section className="wl-card wl-history-pick" variants={rise}>
        <label className="wl-field">
          <span>{t.pick}</span>
          <input type="date" value={date} min={[DX, FIRST].sort()[0]} max={TODAY} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <p className="wl-small wl-muted">{t.phases}</p>
        <div className="wl-history-phases">
          {seed.timeline.map((e) => (
            <button type="button" key={e.date + e.titleZh} className="wl-history-chip" aria-pressed={e.date === date}
              style={{ ['--tone' as string]: PHASE_TONE[e.phase] ?? 'var(--wl-sunrise)' }} onClick={() => setDate(e.date)}>
              <time>{e.date.slice(2).replace(/-/g, '/')}</time> {title(e)}
            </button>
          ))}
        </div>
      </motion.section>

      <motion.section key={date} className="wl-history-grid" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <article className="wl-card wl-history-head">
          <p className="wl-history-date">{date}</p>
          <p className="wl-strong">{view.dayN > 0 ? t.dayN(view.dayN) : '—'} · {t.dPlus(view.dPlus)}</p>
          {view.stage && <p><Flag size={14} aria-hidden="true" /> {t.stage}：<strong>{title(view.stage)}</strong></p>}
          <p><BedDouble size={14} aria-hidden="true" /> {view.stay ? t.inStay(view.stay.from, view.stay.to, lang === 'en' ? view.stay.labelEn : view.stay.labelZh) : t.home}</p>
        </article>

        <article className="wl-card">
          <h2 className="wl-history-h"><Pill size={16} aria-hidden="true" /> {t.meds}</h2>
          {view.meds.length ? (
            <ul className="wl-history-list">
              {view.meds.map((m) => (
                <li key={m.drug}><strong>{m.name} {m.dose}</strong> <span className="wl-muted">{t.perDay(m.perDay)} {m.unit}{m.selfPay ? ` · ${t.selfPay}` : ''}</span></li>
              ))}
            </ul>
          ) : <p className="wl-muted wl-small">{t.medsNone}</p>}
        </article>

        <article className="wl-card">
          <h2 className="wl-history-h"><Activity size={16} aria-hidden="true" /> {t.labs}</h2>
          {view.lab ? (
            <>
              <p className="wl-small wl-muted">{t.labsOn(view.lab.date, view.lab.date === date)}</p>
              <dl className="wl-history-labs">
                {(['wbc', 'hb', 'plt'] as K[]).map((k) => (
                  <div key={k} data-vs={vs(k, view.lab![k])}>
                    <dt>{t.names[k]}</dt>
                    <dd>{fmt(k, view.lab![k])} <small>{R[k].unit}</small></dd>
                    <dd className="wl-history-vs">{t.vs[vs(k, view.lab![k])]}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : <p className="wl-muted wl-small">{t.labsNone}</p>}
        </article>

        <article className="wl-card">
          <h2 className="wl-history-h"><Dna size={16} aria-hidden="true" /> {t.mol}</h2>
          {view.mol.length ? (
            <ul className="wl-history-list">
              {view.mol.map((m) => <li key={m.date + m.test}><span className="wl-muted">{m.date}</span> {t.test[m.test] ?? m.test}：<strong>{t.result[m.result] ?? m.result}</strong></li>)}
            </ul>
          ) : <p className="wl-muted wl-small">{t.molNone}</p>}
        </article>

        <article className="wl-card wl-history-wide">
          <h2 className="wl-history-h"><CalendarSearch size={16} aria-hidden="true" /> {t.events}</h2>
          {view.events.length ? (
            <ul className="wl-history-list">
              {view.events.map((e) => <li key={e.date + e.titleZh}><span className="wl-muted">{e.date}</span> <strong>{title(e)}</strong> — {lang === 'en' ? e.detailEn : e.detailZh}</li>)}
            </ul>
          ) : <p className="wl-muted wl-small">{t.eventsNone}</p>}
        </article>
      </motion.section>
      <p className="wl-small wl-muted">{t.source}</p>
    </Page>
  );
}
