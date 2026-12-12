// 按月記帳：移植舊版 Excel／R 的「家庭現金餘額」。每月填實領收入、理賠入帳與五類支出，
// 算出每個月底的餘額、第一次不夠的月份與第 1 月開始時要準備的現金。計算在 @wannalive/finance 的 caseCashflow。
import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarClock, CircleAlert, Eraser, FileSpreadsheet, Info, PiggyBank, ShieldCheck, TableProperties } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CASE_DEMO_INITIAL_CASH, type CaseDataStatus } from '@wannalive/finance';
import { Card, SectionTitle, ui } from '../health/shared/ui';
import { useThemeColors } from '../health/shared/useThemeColors';
import { LEDGER_FIELDS, blankLedger, demoLedger, runLedger, type LedgerField, type LedgerRow } from './lib/ledger';
import s from './finance.module.css';

const STATUSES: CaseDataStatus[] = ['actual', 'estimate', 'demo', 'unverified', 'pending'];

const T = {
  'zh-TW': {
    inputs: '每個月的收入與支出',
    table: '每月收支表',
    inputsHint: '一列是一個月，從確診或開始治療的那個月算第 1 月。金額填家裡實際收到或付出的錢。',
    start: '第 1 月開始時手上的現金',
    loadDemo: '帶入示範數字',
    clear: '清空重填',
    demoNote: '表格裡的是舊版模型的示範數字，代表一個虛構家庭，不是小盧的實際收支。換成你家的數字會更準。',
    statusHint: '資料狀態選「實際」「含估計」或「示範」的月份才會計算。從第 1 月往後數，遇到「未核對」或「待補」就停，後面的月份先不算。',
    month: '月份',
    monthN: (m: number) => `第 ${m} 月`,
    status: '資料狀態',
    statusLabel: { actual: '實際', estimate: '含估計', demo: '示範', unverified: '未核對', pending: '待補' } as Record<CaseDataStatus, string>,
    field: {
      netIncome: '實領收入',
      insuranceReceived: '理賠入帳',
      living: '生活開銷',
      medical: '自費醫療',
      copay: '部分負擔',
      transport: '交通',
      paidCare: '付費照顧',
    } as Record<LedgerField, string>,
    balance: '月底餘額',
    notCounted: '未計算',
    results: '按月估算結果',
    need: '第 1 月開始時至少要有',
    needSub: '才能讓已計算的每個月底都不低於 0 元',
    gap: '最高缺口',
    gapNone: '沒有缺口',
    first: '第幾月開始不夠',
    firstNone: '每個月底都撐得住',
    last: (m: number) => `第 ${m} 月底餘額`,
    storyOk: (n: number, need: string) => `照這些數字，已計算的 ${n} 個月，月底餘額都沒有低於 0 元。第 1 月開始時至少要有 ${need}。`,
    storyBad: (m: number, gap: string, need: string) => `照這些數字，第 ${m} 月底開始不夠，最多差 ${gap}。想讓每個月底都不低於 0 元，第 1 月開始時要有 ${need}。`,
    partial: (n: number) => `只算到第 ${n} 月，第 ${n + 1} 月還沒核對。核對後把資料狀態改成「實際」或「含估計」，就會接著往下算。`,
    estimates: '有些月份含估計金額，實際入帳後記得更新。',
    errMonth1: '第 1 月還沒核對。先把第 1 月的金額填完，資料狀態選「實際」「含估計」或「示範」。',
    errInitial: '期初現金要是 0 或正的整數。',
    errMissing: (m: number, f: string) => `第 ${m} 月的「${f}」還沒填。沒有這筆錢請填 0。`,
    errInvalid: (m: number, f: string) => `第 ${m} 月的「${f}」要是 0 或正的整數。`,
    chartTitle: '每個月底還剩多少',
    zero: '0 元',
    disclaimer: '這是幫忙規劃的估算，不是理財或保險建議。實際金額以收據、帳單和保單為準；需要時可以找醫院社工或個管師討論補助。',
  },
  en: {
    inputs: 'Income and costs each month',
    table: 'Monthly ledger',
    inputsHint: 'One row per month, counting the month of diagnosis or the start of treatment as month 1. Enter money your family actually received or paid.',
    start: 'Cash on hand at the start of month 1',
    loadDemo: 'Load sample figures',
    clear: 'Clear all',
    demoNote: 'The table holds sample figures from the earlier model for a made-up family, not Lu’s real income and costs. Your own figures will be more accurate.',
    statusHint: 'Only months marked Actual, Includes estimates or Sample are counted. Counting starts at month 1 and stops at the first Not checked or Missing month.',
    month: 'Month',
    monthN: (m: number) => `Month ${m}`,
    status: 'Status',
    statusLabel: { actual: 'Actual', estimate: 'Includes estimates', demo: 'Sample', unverified: 'Not checked', pending: 'Missing' } as Record<CaseDataStatus, string>,
    field: {
      netIncome: 'Take-home pay',
      insuranceReceived: 'Insurance paid out',
      living: 'Living costs',
      medical: 'Out-of-pocket medical',
      copay: 'Co-payment',
      transport: 'Transport',
      paidCare: 'Paid care',
    } as Record<LedgerField, string>,
    balance: 'Month-end balance',
    notCounted: 'Not counted',
    results: 'Monthly results',
    need: 'Have at least this at the start of month 1',
    needSub: 'to keep every counted month-end at or above NT$0',
    gap: 'Biggest shortfall',
    gapNone: 'No shortfall',
    first: 'First short month',
    firstNone: 'Every month-end holds',
    last: (m: number) => `Month ${m} closing balance`,
    storyOk: (n: number, need: string) => `On these numbers, none of the ${n} counted month-ends drops below NT$0. Start month 1 with at least ${need}.`,
    storyBad: (m: number, gap: string, need: string) => `On these numbers, money runs short at the end of month ${m}, by up to ${gap}. To keep every month-end at or above NT$0, start month 1 with ${need}.`,
    partial: (n: number) => `Counted up to month ${n}; month ${n + 1} isn't checked yet. Once it is, set its status to Actual or Includes estimates and the count continues.`,
    estimates: 'Some months include estimates. Update them once the money comes in or goes out.',
    errMonth1: 'Month 1 isn\'t checked yet. Fill in its amounts and set its status to Actual, Includes estimates or Sample.',
    errInitial: 'Starting cash must be 0 or a positive whole number.',
    errMissing: (m: number, f: string) => `Month ${m}: "${f}" is blank. Enter 0 if there was none.`,
    errInvalid: (m: number, f: string) => `Month ${m}: "${f}" must be 0 or a positive whole number.`,
    chartTitle: 'What is left at each month-end',
    zero: 'NT$0',
    disclaimer: 'A planning estimate, not financial or insurance advice. Real amounts depend on receipts, bills and policies; the hospital social worker or case manager can help with financial support.',
  },
} as const;

const ntd = (v: number) => `${v < 0 ? '-' : ''}NT$${Math.abs(Math.round(v)).toLocaleString()}`;
const short = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)));

interface Props {
  lang: 'zh-TW' | 'en';
  rows: LedgerRow[];
  setRows: Dispatch<SetStateAction<LedgerRow[]>>;
  cash: string;
  setCash: (v: string) => void;
}

export default function MonthlyLedger({ lang, rows, setRows, cash, setCash }: Props) {
  const t = T[lang];
  const c = useThemeColors();
  const reduce = useReducedMotion();
  const outcome = useMemo(() => runLedger(rows, cash), [rows, cash]);
  const patch = (month: number, p: Partial<LedgerRow>) => setRows((list) => list.map((r) => (r.month === month ? { ...r, ...p } : r)));
  const hasDemo = rows.some((r) => r.status === 'demo');

  const error =
    outcome.kind === 'month1'
      ? t.errMonth1
      : outcome.kind === 'initial'
        ? t.errInitial
        : outcome.kind === 'missing'
          ? t.errMissing(outcome.month, t.field[outcome.field])
          : outcome.kind === 'invalid'
            ? t.errInvalid(outcome.month, t.field[outcome.field])
            : null;
  const result = outcome.kind === 'ok' ? outcome.result : null;
  const sum = result?.summary;
  const isShort = !!sum && sum.firstShortfallMonth !== null;
  const story = sum
    ? isShort
      ? t.storyBad(sum.firstShortfallMonth!, ntd(sum.peakGap), ntd(sum.requiredInitialCash))
      : t.storyOk(sum.calculatedMonths, ntd(sum.requiredInitialCash))
    : '';
  const bars = result ? result.months.filter((m) => m.calculated).map((m) => ({ month: m.month, balance: m.balance! })) : [];

  return (
    <>
      <Card aria-label={t.inputs}>
        <SectionTitle icon={<TableProperties size={18} />} hint={t.inputsHint}>
          {t.inputs}
        </SectionTitle>
        <div className={s.form}>
          <label className={ui.field}>
            <span>{t.start}</span>
            <span className={s.inputWrap}>
              <span className={s.affix}>NT$</span>
              <input className={`${ui.input} ${s.num}`} type="number" inputMode="numeric" min={0} value={cash} onChange={(e) => setCash(e.target.value)} />
            </span>
          </label>
          <div className={s.evActions}>
            <button type="button" className={ui.btnGhost} onClick={() => { setRows(demoLedger()); setCash(String(CASE_DEMO_INITIAL_CASH)); }}>
              <FileSpreadsheet size={16} aria-hidden /> {t.loadDemo}
            </button>
            <button type="button" className={ui.btnGhost} onClick={() => { setRows(blankLedger()); setCash(''); }}>
              <Eraser size={16} aria-hidden /> {t.clear}
            </button>
          </div>
          {hasDemo && (
            <p className={s.stated}>
              <Info size={14} aria-hidden /> {t.demoNote}
            </p>
          )}
          <p className={s.hint}>{t.statusHint}</p>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard-focusable */}
          <section className={s.ledgerWrap} tabIndex={0} aria-label={t.table}>
            <table className={s.ledger}>
              <thead>
                <tr>
                  <th scope="col">{t.month}</th>
                  <th scope="col">{t.status}</th>
                  {LEDGER_FIELDS.map((f) => (
                    <th scope="col" key={f}>{t.field[f]}</th>
                  ))}
                  <th scope="col">{t.balance}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const res = result?.months[i];
                  const counted = !!res?.calculated;
                  return (
                    <tr key={r.month} className={counted ? undefined : s.ledgerIdle}>
                      <th scope="row">{t.monthN(r.month)}</th>
                      <td>
                        <select
                          className={`${ui.input} ${s.ledgerStatus}`}
                          value={r.status}
                          aria-label={`${t.monthN(r.month)} ${t.status}`}
                          onChange={(e) => patch(r.month, { status: e.target.value as CaseDataStatus })}
                        >
                          {STATUSES.map((st) => (
                            <option key={st} value={st}>{t.statusLabel[st]}</option>
                          ))}
                        </select>
                      </td>
                      {LEDGER_FIELDS.map((f) => (
                        <td key={f}>
                          <input
                            className={`${ui.input} ${s.num} ${s.ledgerInput}`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={1}
                            value={r[f]}
                            aria-label={`${t.monthN(r.month)} ${t.field[f]}`}
                            onChange={(e) => patch(r.month, { [f]: e.target.value })}
                          />
                        </td>
                      ))}
                      <td className={`${s.num} ${s.ledgerBalance} ${counted && res!.balance! < 0 ? s.bad : ''}`}>
                        {counted ? ntd(res!.balance!) : t.notCounted}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </div>
      </Card>

      <Card aria-label={t.results} className={s.results}>
        <SectionTitle icon={<PiggyBank size={18} />}>{t.results}</SectionTitle>
        {error && (
          <p className={s.warn} role="alert">
            <CircleAlert size={16} aria-hidden /> {error}
          </p>
        )}
        {sum && (
          <>
            <div className={s.kpis}>
              <div className={`${s.kpi} ${s.kpiMain}`}>
                <span className={s.kpiLabel}>{t.need}</span>
                <motion.span key={sum.requiredInitialCash} className={s.kpiValue} initial={reduce ? false : { opacity: 0.3, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                  {ntd(sum.requiredInitialCash)}
                </motion.span>
                <span className={s.kpiSub}>{t.needSub}</span>
              </div>
              <div className={s.kpi}>
                <span className={s.kpiLabel}>{t.gap}</span>
                <span className={`${s.kpiValue} ${isShort ? s.bad : s.good}`}>{isShort ? ntd(sum.peakGap) : t.gapNone}</span>
              </div>
              <div className={s.kpi}>
                <span className={s.kpiLabel}>
                  <CalendarClock size={14} aria-hidden /> {t.first}
                </span>
                <span className={`${s.kpiValue} ${isShort ? s.bad : s.good}`}>{isShort ? t.monthN(sum.firstShortfallMonth!) : t.firstNone}</span>
              </div>
              <div className={`${s.kpi} ${s.kpiWide}`}>
                <span className={s.kpiLabel}>{t.last(sum.calculatedMonths)}</span>
                <span className={`${s.kpiValue} ${sum.lastMonthBalance < 0 ? s.bad : ''}`}>{ntd(sum.lastMonthBalance)}</span>
              </div>
            </div>
            <p className={s.story}>
              {isShort ? <CircleAlert size={18} aria-hidden className={s.bad} /> : <ShieldCheck size={18} aria-hidden className={s.good} />}
              <span>{story}</span>
            </p>
            {!sum.fullYearAvailable && <p className={s.hint}>{t.partial(sum.calculatedMonths)}</p>}
            {sum.containsEstimates && <p className={s.hint}>{t.estimates}</p>}

            <h3 className={s.chartTitle}>{t.chartTitle}</h3>
            <div className={s.chart} role="img" aria-label={`${t.chartTitle}. ${story}`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bars} margin={{ top: 16, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={c['--wl-border']} strokeDasharray="3 6" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={(m) => (lang === 'zh-TW' ? `${m}月` : `M${m}`)} tick={{ fill: c['--wl-text-muted'], fontSize: 11 }} stroke={c['--wl-border']} />
                  <YAxis tickFormatter={short} tick={{ fill: c['--wl-text-muted'], fontSize: 11 }} stroke={c['--wl-border']} width={44} />
                  <Tooltip
                    cursor={{ fill: 'transparent' }}
                    contentStyle={{ background: c['--wl-bg-elevated'], border: `1px solid ${c['--wl-border']}`, borderRadius: 12, color: c['--wl-text'] }}
                    labelFormatter={(m) => t.monthN(Number(m))}
                    formatter={(v) => [ntd(Number(v)), t.balance]}
                  />
                  <ReferenceLine y={0} stroke={c['--wl-text-muted']} label={{ value: t.zero, position: 'insideTopRight', fill: c['--wl-text-muted'], fontSize: 11 }} />
                  <Bar dataKey="balance" radius={[6, 6, 6, 6]} isAnimationActive={!reduce} animationDuration={700}>
                    {bars.map((b) => (
                      <Cell key={b.month} fill={b.balance < 0 ? c['--wl-alert'] : c['--wl-leaf']} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
        <p className={ui.disclaimer}>{t.disclaimer}</p>
      </Card>
    </>
  );
}
