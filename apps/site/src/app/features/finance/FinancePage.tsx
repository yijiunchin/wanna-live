import { useCallback, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CalendarClock, CircleAlert, Cloud, CloudOff, HandCoins, Info, PiggyBank, Plus, Receipt, ShieldCheck, Trash2, Wallet } from 'lucide-react';
import { CASE_DEMO_INITIAL_CASH } from '@wannalive/finance';
import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { seed } from '../health/shared/api';
import { Card, Page, PageHero, SectionTitle, ui } from '../health/shared/ui';
import { useThemeColors } from '../health/shared/useThemeColors';
import { runEstimate } from './lib/estimate';
import { receiptEvents } from './lib/receipts';
import ReferenceBadge from '../../components/ReferenceBadge';
import s from './finance.module.css';
import { radioKeys } from '../../lib/a11y';
import MonthlyLedger from './MonthlyLedger';
import { demoLedger, type LedgerRow } from './lib/ledger';
import { DEFAULT_COURSE, DEFAULT_DAILY, DEFAULT_YEAR, type CourseForm, type Ev, type FinanceForm, type FinanceMode } from './lib/plan';
import FirstYearPlanner from './firstYear/FirstYearPlanner';
import CourseEstimator from './firstYear/CourseEstimator';
import { usePlanSync, type SaveState } from './lib/usePlanSync';


const STATED_DAILY = 2009;

const T = {
  'zh-TW': {
    eyebrow: '治療費用',
    mode: '估算方式',
    modeDaily: '逐日估算',
    modeMonthly: '按月記帳',
    modeYear: '首年準備金',
    modeCourse: '依療程回推',
    title: '錢撐得住嗎？',
    lead: '把每天的藥費、每個月的收支和幾筆大額花費放進來，看看餘額會怎麼走、什麼時候需要準備。收支項目多的話，可以改用按月記帳。',
    inputs: '先填幾個數字',
    inputsHint: '預設是示範數字，請換成自己家的情況。',
    days: '要估幾天',
    daysUnit: '天',
    start: '現在手上可動用的現金',
    drug: '每天的自費藥費',
    drugPh: '還不確定可以先空著',
    drugNote: seed.patient.maintenanceDailyCostNote,
    drugTry: `帶入小盧的實際藥費 NT$${STATED_DAILY.toLocaleString()}`,
    drugStated: '這是小盧的收據金額：21 顆 42,189 元，每顆 2,009 元。換成你自己的藥費會更準。',
    drugEmpty: '藥費還沒填，結果可能過於樂觀。',
    income: '每月家庭收入',
    living: '每月生活開銷',
    reserve: '最少想留多少錢在身邊',
    reserveHint: '萬一臨時要用錢的安全線',
    events: '一次性的收入或支出',
    eventsHint: '例如保險理賠、住院自費、交通住宿。',
    evDay: '第幾天',
    evAmount: '金額',
    evLabel: '說明',
    evOut: '支出',
    evIn: '收入',
    evAdd: '新增一筆',
    receiptsTry: '帶入小盧第一次住院的 9 張收據',
    receiptsNote: '第一次住院 54 天，健保給付約 68.8 萬點，部分負擔 0；家裡自付 187,913 元，其中 180,000 元是病房費自付差額。另有化療前冷凍保存精子 12,000 元、家人抽血配對 520 元。',
    evRemove: '刪除',
    results: '估算結果',
    need: '一開始要準備',
    needSub: '才能全程不低於安全線',
    gap: '最大缺口',
    gapNone: '沒有缺口',
    first: '第幾天開始不夠',
    firstNone: '全程撐得住',
    firstDay: (d: number) => (d === 0 ? '一開始就不夠' : `第 ${d} 天`),
    lowest: (d: number, v: string) => `最低點在第 ${d} 天，餘額約 ${v}。`,
    storyOk: (need: string) => `照這樣估，手上的錢撐得住。想全程守住安全線，一開始要有 ${need}。`,
    storyBad: (day: string, gap: string, need: string) => `照這樣估，${day}餘額會掉到安全線以下，最多差 ${gap}。想全程守住，一開始要準備 ${need}。`,
    chartTitle: '餘額每天怎麼走',
    floor: '安全線',
    zero: '0 元',
    dayLabel: (d: number) => `第 ${d} 天`,
    balance: '餘額',
    fallback: '目前使用簡易試算（正式模型尚未載入）。',
    disclaimer: '這是幫忙規劃的估算，不是理財或保險建議。實際金額以收據、帳單和保單為準；需要時可以找醫院社工或個管師討論補助。',
  },
  en: {
    eyebrow: 'Treatment costs',
    mode: 'How to estimate',
    modeDaily: 'Day by day',
    modeMonthly: 'Month by month',
    modeYear: 'First-year reserve',
    modeCourse: 'From the treatment course',
    title: 'Will the money hold?',
    lead: 'Add the daily drug cost, monthly income and spending, and any big one-off costs. See how the balance moves and when to prepare. With many kinds of income and costs, switch to month by month.',
    inputs: 'A few numbers first',
    inputsHint: 'These are sample figures — replace them with your family\'s.',
    days: 'How many days',
    daysUnit: 'days',
    start: 'Cash available now',
    drug: 'Daily out-of-pocket drug cost',
    drugPh: 'Leave blank if unsure',
    drugNote: 'From Lu\'s self-pay statement: 21 pills for NT$42,189, NT$2,009 each, fully out of pocket.',
    drugTry: `Use Lu's actual cost, NT$${STATED_DAILY.toLocaleString()}`,
    drugStated: 'Lu\'s receipt: 21 pills for NT$42,189, NT$2,009 each. Your own figure will be more accurate.',
    drugEmpty: 'Drug cost is blank, so the result may be too rosy.',
    income: 'Monthly household income',
    living: 'Monthly living costs',
    reserve: 'Minimum cash to keep on hand',
    reserveHint: 'Your safety line for emergencies',
    events: 'One-off income or costs',
    eventsHint: 'E.g. insurance payouts, hospital fees, travel and lodging.',
    evDay: 'Day',
    evAmount: 'Amount',
    evLabel: 'Note',
    evOut: 'Cost',
    evIn: 'Income',
    evAdd: 'Add one',
    receiptsTry: 'Load the 9 receipts from Lu’s first stay',
    receiptsNote: 'First stay: 54 days. Insurance covered about 688,000 points with no co-pay, yet the family paid NT$187,913 themselves, NT$180,000 of it for the ward room. Plus NT$12,000 to freeze sperm before chemo and NT$520 for a family member’s matching blood test.',
    evRemove: 'Remove',
    results: 'Results',
    need: 'Start with',
    needSub: 'to stay above the safety line throughout',
    gap: 'Biggest shortfall',
    gapNone: 'No shortfall',
    first: 'First short day',
    firstNone: 'Never short',
    firstDay: (d: number) => (d === 0 ? 'Short from the start' : `Day ${d}`),
    lowest: (d: number, v: string) => `Lowest point: day ${d}, about ${v}.`,
    storyOk: (need: string) => `On these numbers, the money holds. To stay above the safety line throughout, start with ${need}.`,
    storyBad: (day: string, gap: string, need: string) => `On these numbers, the balance drops below the safety line on ${day.toLowerCase()}, short by up to ${gap}. To stay safe throughout, start with ${need}.`,
    chartTitle: 'How the balance moves',
    floor: 'Safety line',
    zero: 'NT$0',
    dayLabel: (d: number) => `Day ${d}`,
    balance: 'Balance',
    fallback: 'Using a simple estimate (the full model isn\'t loaded yet).',
    disclaimer: 'A planning estimate, not financial or insurance advice. Real amounts depend on receipts, bills and policies; the hospital social worker or case manager can help with financial support.',
  },
} as const;

const ntd = (v: number) => `${v < 0 ? "-" : ""}NT$${Math.abs(Math.round(v)).toLocaleString()}`;
const short = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)));

function NumField(props: { label: string; value: string; onChange: (v: string) => void; hint?: string; placeholder?: string; prefix?: string; suffix?: string }) {
  return (
    <label className={ui.field}>
      <span>{props.label}</span>
      <span className={s.inputWrap}>
        {props.prefix && <span className={s.affix}>{props.prefix}</span>}
        <input
          className={`${ui.input} ${s.num}`}
          type="number"
          inputMode="numeric"
          min={0}
          value={props.value}
          placeholder={props.placeholder}
          onChange={(e) => props.onChange(e.target.value)}
        />
        {props.suffix && <span className={s.affix}>{props.suffix}</span>}
      </span>
      {props.hint && <span className={s.hint}>{props.hint}</span>}
    </label>
  );
}

/** 把輸入框的字串轉成數字，非數字當成 0。 */
const n = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export default function FinancePage({ circleId, lang }: { circleId: string; lang: 'zh-TW' | 'en' }) {
  const t = T[lang];
  const c = useThemeColors();
  const reduce = useReducedMotion();
  const [days, setDays] = useState(DEFAULT_DAILY.days);
  const [start, setStart] = useState(DEFAULT_DAILY.start);
  const [drug, setDrug] = useState(DEFAULT_DAILY.drug);
  const [drugStated, setDrugStated] = useState(false);
  const [income, setIncome] = useState(DEFAULT_DAILY.income);
  const [living, setLiving] = useState(DEFAULT_DAILY.living);
  const [reserve, setReserve] = useState(DEFAULT_DAILY.reserve);
  const [events, setEvents] = useState<Ev[]>(DEFAULT_DAILY.events);
  const [fromReceipts, setFromReceipts] = useState(false);
  const [mode, setMode] = useState<FinanceMode>('daily');
  const [yearCash, setYearCash] = useState(DEFAULT_YEAR.cash);
  const [yearFloor, setYearFloor] = useState(DEFAULT_YEAR.floor);
  const [yearKeep, setYearKeep] = useState(DEFAULT_YEAR.keep);
  const [course, setCourse] = useState<CourseForm>(DEFAULT_COURSE);
  const [ledgerRows, setLedgerRows] = useState<LedgerRow[]>(demoLedger);
  const [ledgerCash, setLedgerCash] = useState(String(CASE_DEMO_INITIAL_CASH));

  const form: FinanceForm = useMemo(
    () => ({
      mode,
      daily: { days, start, drug, income, living, reserve, events },
      monthly: { cash: ledgerCash, rows: ledgerRows },
      year: { cash: yearCash, floor: yearFloor, keep: yearKeep },
      course,
    }),
    [mode, days, start, drug, income, living, reserve, events, ledgerCash, ledgerRows, yearCash, yearFloor, yearKeep, course],
  );
  const applyForm = useCallback((f: FinanceForm) => {
    setMode(f.mode);
    setDays(f.daily.days);
    setStart(f.daily.start);
    setDrug(f.daily.drug);
    setIncome(f.daily.income);
    setLiving(f.daily.living);
    setReserve(f.daily.reserve);
    setEvents(f.daily.events);
    setLedgerCash(f.monthly.cash);
    setLedgerRows(f.monthly.rows);
    setYearCash(f.year.cash);
    setYearFloor(f.year.floor);
    setYearKeep(f.year.keep);
    setCourse(f.course);
  }, []);
  const saveState = usePlanSync(circleId, form, applyForm);

  const dayCount = Math.max(1, Math.min(3650, Math.round(n(days)) || 1));

  const { result, fallback } = useMemo(
    () =>
      runEstimate({
        days: dayCount,
        startingCash: n(start),
        dailyDrugCost: Math.max(0, n(drug)),
        monthlyIncome: Math.max(0, n(income)),
        monthlyLiving: Math.max(0, n(living)),
        reserveFloor: Math.max(0, n(reserve)),
        events: events
          .filter((e) => n(e.day) >= 1 && n(e.amount) > 0)
          .map((e) => ({ day: Math.round(n(e.day)), amount: (e.kind === 'in' ? 1 : -1) * n(e.amount), label: e.label || (e.kind === 'in' ? t.evIn : t.evOut) })),
      }),
    [dayCount, start, drug, income, living, reserve, events, t],
  );

  const low = result.path.reduce((m, p) => (p.balance < m.balance ? p : m), result.path[0] ?? { day: 0, balance: 0 });
  const short_ = result.maxShortfall > 0;
  const story = short_
    ? t.storyBad(t.firstDay(result.firstShortfallDay ?? 0), ntd(result.maxShortfall), ntd(result.requiredStartingCash))
    : t.storyOk(ntd(result.requiredStartingCash));
  const floor = n(reserve);
  const lineColor = short_ ? c['--wl-alert'] : c['--wl-leaf'];

  const loadReceipts = () => {
    const c = seed.costs;
    const list = receiptEvents({ firstAdmission: c.firstAdmission, payments: c.payments.map((p) => ({ ...p, label: lang === 'en' ? p.labelEn : p.label })) });
    setEvents(list.map((e, i) => ({ id: Date.now() + i, day: String(e.day), amount: String(e.amount), label: e.label, kind: 'out' })));
    setDays('60');
    setFromReceipts(true);
  };
  const addEvent = () => setEvents((list) => [...list, { id: Date.now(), day: '30', amount: '', label: '', kind: 'out' }]);
  const patchEvent = (id: number, patch: Partial<Ev>) => setEvents((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  return (
    <Page>
      <PageHero icon={<Wallet size={26} />} eyebrow={t.eyebrow} title={t.title} lead={t.lead} tone="sky" />

      <div className={`${ui.chips} ${s.modeSwitch}`} role="radiogroup" aria-label={t.mode} onKeyDown={radioKeys}>
        {(['daily', 'monthly', 'year', 'course'] as const).map((m) => (
          // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
          <button type="button" key={m} role="radio" aria-checked={mode === m} className={ui.chip} onClick={() => setMode(m)}>
            {{ daily: t.modeDaily, monthly: t.modeMonthly, year: t.modeYear, course: t.modeCourse }[m]}
          </button>
        ))}
      </div>
      <SaveStatus state={saveState} lang={lang} />

      {mode === 'monthly' ? (
        <MonthlyLedger lang={lang} rows={ledgerRows} setRows={setLedgerRows} cash={ledgerCash} setCash={setLedgerCash} />
      ) : mode === 'year' ? (
        <FirstYearPlanner lang={lang} cash={yearCash} setCash={setYearCash} floor={yearFloor} setFloor={setYearFloor} keep={yearKeep} setKeep={setYearKeep} />
      ) : mode === 'course' ? (
        <CourseEstimator lang={lang} form={course} setForm={setCourse} />
      ) : (
      <>

      <Card aria-label={t.inputs}>
        <SectionTitle icon={<HandCoins size={18} />} hint={t.inputsHint}>
          {t.inputs}
        </SectionTitle>
        <div className={s.form}>
          <div className={ui.field}>
            <span>{t.days}</span>
            <div className={ui.chips} role="radiogroup" onKeyDown={radioKeys}>
              {[30, 90, 180, 365].map((d) => (
                // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
                <button type="button" key={d} role="radio" aria-checked={dayCount === d} className={ui.chip} onClick={() => setDays(String(d))}>
                  {d} {t.daysUnit}
                </button>
              ))}
              <input className={`${ui.input} ${s.daysInput}`} type="number" min={1} max={3650} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} aria-label={t.days} />
            </div>
          </div>

          <NumField label={t.start} value={start} onChange={setStart} prefix="NT$" />

          <div className={s.drugBox}>
            <NumField
              label={t.drug}
              value={drug}
              onChange={(v) => {
                setDrug(v);
                setDrugStated(false);
              }}
              prefix="NT$"
              suffix={lang === 'zh-TW' ? '／天' : '/day'}
              placeholder={t.drugPh}
            />
            <p className={s.drugNote}>
              <Receipt size={14} aria-hidden /> {lang === 'zh-TW' ? t.drugNote : T.en.drugNote}
            </p>
            {!drug && (
              <button type="button"
                className={ui.btnSoft}
                onClick={() => {
                  setDrug(String(STATED_DAILY));
                  setDrugStated(true);
                }}
              >
                {t.drugTry}
              </button>
            )}
            {drug && drugStated && (
              <p className={s.stated}>
                <Info size={14} aria-hidden /> {t.drugStated}
              </p>
            )}
          </div>

          <div className={ui.grid2}>
            <NumField label={t.income} value={income} onChange={setIncome} prefix="NT$" />
            <NumField label={t.living} value={living} onChange={setLiving} prefix="NT$" />
          </div>
          <NumField label={t.reserve} value={reserve} onChange={setReserve} prefix="NT$" hint={t.reserveHint} />

          <div className={s.events}>
            <div>
              <strong className={s.eventsTitle}>{t.events}</strong>
              <p className={s.hint}>{t.eventsHint}</p>
            </div>
            <AnimatePresence initial={false}>
              {events.map((e) => (
                <motion.div key={e.id} className={s.eventRow} initial={reduce ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={reduce ? undefined : { opacity: 0, height: 0 }}>
                  <div className={s.eventGrid}>
                    <div className={`${ui.chips} ${s.kindToggle}`} role="radiogroup" onKeyDown={radioKeys}>
                      {(['out', 'in'] as const).map((k) => (
                        // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
                        <button type="button" key={k} role="radio" aria-checked={e.kind === k} className={ui.chip} onClick={() => patchEvent(e.id, { kind: k })}>
                          {k === 'out' ? t.evOut : t.evIn}
                        </button>
                      ))}
                    </div>
                    <label className={ui.field}>
                      {t.evDay}
                      <input className={ui.input} type="number" min={1} inputMode="numeric" value={e.day} onChange={(x) => patchEvent(e.id, { day: x.target.value })} />
                    </label>
                    <label className={ui.field}>
                      {t.evAmount}
                      <input className={ui.input} type="number" min={0} inputMode="numeric" value={e.amount} onChange={(x) => patchEvent(e.id, { amount: x.target.value })} />
                    </label>
                    <label className={`${ui.field} ${s.evLabel}`}>
                      {t.evLabel}
                      <input className={ui.input} value={e.label} onChange={(x) => patchEvent(e.id, { label: x.target.value })} />
                    </label>
                    <button type="button" className={s.remove} onClick={() => setEvents((list) => list.filter((x) => x.id !== e.id))} aria-label={t.evRemove}>
                      <Trash2 size={18} />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            <div className={s.evActions}>
              <button type="button" className={ui.btnGhost} onClick={addEvent}>
                <Plus size={16} aria-hidden /> {t.evAdd}
              </button>
              <button type="button" className={ui.btnGhost} onClick={loadReceipts}>
                <Receipt size={16} aria-hidden /> {t.receiptsTry}
              </button>
            </div>
            <ReferenceBadge show={fromReceipts && events.length > 0} />
            {fromReceipts && events.length > 0 && <p className={s.hint}>{t.receiptsNote}</p>}
          </div>
        </div>
      </Card>

      <Card aria-label={t.results} className={s.results}>
        <SectionTitle icon={<PiggyBank size={18} />}>{t.results}</SectionTitle>
        {!drug && (
          <p className={s.warn}>
            <CircleAlert size={16} aria-hidden /> {t.drugEmpty}
          </p>
        )}
        <div className={s.kpis}>
          <div className={`${s.kpi} ${s.kpiMain}`}>
            <span className={s.kpiLabel}>{t.need}</span>
            <motion.span key={result.requiredStartingCash} className={s.kpiValue} initial={reduce ? false : { opacity: 0.3, y: 6 }} animate={{ opacity: 1, y: 0 }}>
              {ntd(result.requiredStartingCash)}
            </motion.span>
            <span className={s.kpiSub}>{t.needSub}</span>
          </div>
          <div className={s.kpi}>
            <span className={s.kpiLabel}>{t.gap}</span>
            <span className={`${s.kpiValue} ${short_ ? s.bad : s.good}`}>{short_ ? ntd(result.maxShortfall) : t.gapNone}</span>
          </div>
          <div className={s.kpi}>
            <span className={s.kpiLabel}>
              <CalendarClock size={14} aria-hidden /> {t.first}
            </span>
            <span className={`${s.kpiValue} ${result.firstShortfallDay != null ? s.bad : s.good}`}>
              {result.firstShortfallDay != null ? t.firstDay(result.firstShortfallDay) : t.firstNone}
            </span>
          </div>
        </div>
        <p className={s.story}>
          {short_ ? <CircleAlert size={18} aria-hidden className={s.bad} /> : <ShieldCheck size={18} aria-hidden className={s.good} />}
          <span>
            {story}
            {lang === "en" ? " " : ""}
            {t.lowest(low.day, ntd(low.balance))}
          </span>
        </p>

        <h3 className={s.chartTitle}>{t.chartTitle}</h3>
        <div className={s.chart} role="img" aria-label={`${t.chartTitle}. ${story}`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={result.path} margin={{ top: 16, right: 12, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="wl-fin-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={lineColor} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={lineColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={c['--wl-border']} strokeDasharray="3 6" vertical={false} />
              <XAxis dataKey="day" type="number" domain={[0, dayCount]} tick={{ fill: c['--wl-text-muted'], fontSize: 11 }} stroke={c['--wl-border']} tickCount={6} />
              <YAxis tickFormatter={short} tick={{ fill: c['--wl-text-muted'], fontSize: 11 }} stroke={c['--wl-border']} width={44} />
              <Tooltip
                contentStyle={{ background: c['--wl-bg-elevated'], border: `1px solid ${c['--wl-border']}`, borderRadius: 12, color: c['--wl-text'] }}
                labelFormatter={(d) => t.dayLabel(Number(d))}
                formatter={(v) => [ntd(Number(v)), t.balance]}
              />
              <ReferenceLine y={0} stroke={c['--wl-text-muted']} />
              <ReferenceLine y={floor} stroke={c['--wl-gold']} strokeDasharray="6 4" strokeWidth={2} label={{ value: t.floor, position: 'insideTopRight', fill: c['--wl-text-muted'], fontSize: 11 }} />
              {events
                .filter((e) => n(e.day) >= 1 && n(e.day) <= dayCount && n(e.amount) > 0)
                .map((e) => (
                  <ReferenceLine key={e.id} x={Math.round(n(e.day))} stroke={e.kind === 'in' ? c['--wl-leaf'] : c['--wl-rose']} strokeDasharray="2 4" />
                ))}
              <Area type="monotone" dataKey="balance" stroke={lineColor} strokeWidth={3} fill="url(#wl-fin-fill)" isAnimationActive={!reduce} animationDuration={900} />
              <ReferenceDot x={low.day} y={low.balance} r={6} fill={lineColor} stroke={c['--wl-bg-elevated']} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        {fallback && <p className={s.hint}>{t.fallback}</p>}
        <p className={ui.disclaimer}>{t.disclaimer}</p>
      </Card>
      </>
      )}
    </Page>
  );
}

const SAVE_TEXT: Record<'zh-TW' | 'en', Record<SaveState, string>> = {
  'zh-TW': {
    demo: '示範模式：數字不會儲存，離開頁面就回到預設值。',
    loading: '正在讀取上次儲存的數字…',
    loadFailed: '讀不到上次儲存的數字，這次的修改不會儲存。請檢查網路後重新整理頁面。',
    idle: '修改後會自動儲存，照護圈裡能看治療費用的人都會看到同一份。',
    saving: '儲存中…',
    saved: '已自動儲存，照護圈裡能看治療費用的人都會看到同一份。',
    error: '儲存失敗，請檢查網路，再改一次數字就會重新儲存。',
  },
  en: {
    demo: 'Demo mode: numbers aren’t saved and reset when you leave the page.',
    loading: 'Loading your saved numbers…',
    loadFailed: 'Couldn’t load your saved numbers, so changes won’t be saved. Check your connection and reload the page.',
    idle: 'Changes save automatically. Everyone in the circle who can see costs sees the same numbers.',
    saving: 'Saving…',
    saved: 'Saved. Everyone in the circle who can see costs sees the same numbers.',
    error: 'Couldn’t save. Check your connection; your next change will try again.',
  },
};

function SaveStatus({ state, lang }: { state: SaveState; lang: 'zh-TW' | 'en' }) {
  const bad = state === 'error' || state === 'loadFailed';
  return (
    <p className={`${s.saveStatus} ${bad ? s.bad : ''}`} role="status" aria-live="polite">
      {bad || state === 'demo' ? <CloudOff size={14} aria-hidden /> : <Cloud size={14} aria-hidden />} {SAVE_TEXT[lang][state]}
    </p>
  );
}
