// 首年準備金：移植舊版 ALL-Demo.html 的試算總覽、全年曲線、補款清單、臨時支出與資料工具。
// 計算在 @wannalive/finance（simulateDaily、familyStress、scenarioRisk、redactDays）。
// 匯入的 Excel 只放在記憶體裡，不會存檔或上傳；可動用資金、保留餘額與策略會跟著試算存檔。
import { useMemo, useRef, useState, type Dispatch, type Ref, type SetStateAction } from 'react';
import { CalendarClock, ChartLine, CircleAlert, Download, FileSpreadsheet, Info, ListChecks, ShieldCheck, Timer, Wallet, X, Zap } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  FIRST_YEAR_DEMO_CASH,
  FIRST_YEAR_DEMO_DAYS,
  FIRST_YEAR_DEMO_FLOOR,
  OPTIONAL_CATEGORIES,
  familyStress,
  redactDays,
  scenarioRisk,
  simulateDaily,
  withExtraExpense,
  type DailySimulation,
  type DayEntry,
} from '@wannalive/finance';
import type { Lang } from '../../../i18n';
import { Card, SectionTitle, ui } from '../../health/shared/ui';
import { useThemeColors } from '../../health/shared/useThemeColors';
import { radioKeys } from '../../../lib/a11y';
import { addDashboards, daysToCsv, download, readBook } from '../lib/workbook';
import { YEAR_TEXT, dayLabel, type YearText } from './text';
import s from './firstYear.module.css';

type Tab = 'overview' | 'curve' | 'ledger' | 'risk' | 'tools';
const TABS: Tab[] = ['overview', 'curve', 'ledger', 'risk', 'tools'];
const MAX = 999999999;
const PAGE = 10;

/** 金額欄：接受 320000 或 320,000。 */
export const readMoney = (v: string) => (/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(v.trim()) ? Number(v.trim().replaceAll(',', '')) : Number.NaN);
const okMoney = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= MAX;

interface Props {
  lang: Lang;
  cash: string;
  setCash: Dispatch<SetStateAction<string>>;
  floor: string;
  setFloor: Dispatch<SetStateAction<string>>;
  keep: boolean;
  setKeep: Dispatch<SetStateAction<boolean>>;
}

interface Local {
  days: DayEntry[][];
  start: number;
  file: File;
}

export default function FirstYearPlanner({ lang, cash, setCash, floor, setFloor, keep, setKeep }: Props) {
  const t: YearText = YEAR_TEXT[lang] as YearText;
  const c = useThemeColors();
  const [tab, setTab] = useState<Tab>('overview');
  const [local, setLocal] = useState<Local | null>(null);
  const [useLocal, setUseLocal] = useState(false);
  const [opts, setOpts] = useState<Record<string, boolean>>(() => Object.fromEntries(OPTIONAL_CATEGORIES.map((k) => [k, true])));
  const [extra, setExtra] = useState('0');
  const [extraDay, setExtraDay] = useState('1');
  const [scen, setScen] = useState([
    { amount: '0', weight: '60' },
    { amount: '10000', weight: '30' },
    { amount: '30000', weight: '10' },
  ]);
  const [alpha, setAlpha] = useState('5');
  const [fee, setFee] = useState('30000');
  const [zoomed, setZoomed] = useState(false);
  const [evidenceDay, setEvidenceDay] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState('');
  const [testMsg, setTestMsg] = useState('');
  const started = useRef(0);
  const log = useRef<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const evidenceRef = useRef<HTMLElement>(null);

  const record = (msg: string) => {
    if (started.current) log.current.push(t.logSecond(Math.round((Date.now() - started.current) / 1000)) + msg);
  };

  const origin = useLocal && local ? local.start : 0;
  const when = (d: number) => dayLabel(d, lang, origin);
  const source = useLocal && local ? local.days : FIRST_YEAR_DEMO_DAYS;

  const u = readMoney(cash);
  const l = readMoney(floor);
  const ex = Number(extra);
  const exDay = Number(extraDay);
  const valid = okMoney(u) && okMoney(l) && okMoney(ex) && Number.isInteger(exDay) && exDay >= 1 && exDay <= 365;

  const sim = useMemo(() => {
    if (!valid) return null;
    const data = withExtraExpense(source, ex, exDay);
    const p = simulateDaily(data, u, l, opts);
    const z = simulateDaily(data, u, 0, opts);
    return { data, p, z, chosen: keep ? p : z, L: keep ? l : 0 };
  }, [valid, source, ex, exDay, u, l, opts, keep]);

  const risk = useMemo(() => {
    if (!sim) return null;
    try {
      return scenarioRisk(sim.data, u, sim.L, opts, scen.map((x) => ({ amount: Number(x.amount), weight: Number(x.weight) })), Number(alpha));
    } catch {
      return null;
    }
  }, [sim, u, opts, scen, alpha]);

  const stress = useMemo(() => {
    const n = Number(fee);
    if (fee.trim() === '' || !okMoney(n)) return null;
    return { reserve: familyStress(n, 20000), settle: familyStress(n, 0) };
  }, [fee]);

  const modeName = keep ? t.keep : t.zero;
  const first = sim?.chosen.plan[0];

  const pickStrategy = (v: boolean) => {
    setKeep(v);
    setEvidenceDay(null);
    record(t.logPicked(v ? t.keep : t.zero));
  };
  const preset = (id: 'usual' | 'at' | 'short' | 'early') => {
    if (id === 'usual') {
      setCash(String(FIRST_YEAR_DEMO_CASH));
      setFloor(String(FIRST_YEAR_DEMO_FLOOR));
    } else if (id === 'early') {
      setKeep(true);
      const f = okMoney(l) && l >= 1 ? l : FIRST_YEAR_DEMO_FLOOR;
      setFloor(String(f));
      setCash(String(Math.max(0, f - 1000)));
    } else if (sim) {
      setCash(String(Math.max(0, sim.chosen.K - (id === 'short' ? 1 : 0))));
    }
    setEvidenceDay(null);
    record(t.logPreset(id));
  };
  const openEvidence = (d: number) => {
    setEvidenceDay(d);
    record(t.logEvidence(when(d)));
    requestAnimationFrame(() => evidenceRef.current?.focus());
  };

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const book = await readBook(file);
      setLocal({ ...book, file });
      setUseLocal(true);
      setCash(String(FIRST_YEAR_DEMO_CASH));
      setEvidenceDay(null);
      setZoomed(false);
      setStatus(t.loaded);
    } catch (e) {
      setStatus(t.loadFailed(e instanceof Error ? e.message : String(e)));
    }
  };
  const backToDemo = () => {
    setUseLocal(false);
    setLocal(null);
    setEvidenceDay(null);
    setZoomed(false);
    if (fileInput.current) fileInput.current.value = '';
    setStatus(t.backed);
  };
  const exportXlsx = async () => {
    if (!local) return;
    setBusy(true);
    setStatus(t.exporting);
    try {
      const blob = await addDashboards(local.file);
      download('首年家庭準備金-私人副本.xlsx', blob, blob.type);
      setStatus(t.exported);
    } catch (e) {
      setStatus(t.exportFailed(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  const plan = sim?.chosen.plan ?? [];
  const pages = Math.max(1, Math.ceil(plan.length / PAGE));
  const pageNow = Math.min(page, pages - 1);

  return (
    <>
      <Card aria-label={t.heading}>
        <h2 className={s.heading}>{t.heading}</h2>
        <p className={s.source}>{useLocal && local ? t.sourceLocal : t.sourceDemo}</p>
        <div className={`${ui.chips} ${s.tabs}`} role="tablist" aria-label={t.tabsLabel}>
          {TABS.map((k) => (
            <button
              type="button"
              key={k}
              role="tab"
              id={`fy-tab-${k}`}
              aria-selected={tab === k}
              aria-controls="fy-panel"
              className={`${ui.chip} ${s.tab}`}
              onClick={() => setTab(k)}
            >
              {t.tabs[k]}
            </button>
          ))}
        </div>
      </Card>

      <div id="fy-panel" role="tabpanel" aria-labelledby={`fy-tab-${tab}`} className={s.panel}>
        {(tab === 'overview' || tab === 'curve' || tab === 'ledger') && (
          <Card aria-label={t.settings}>
            <div className={s.inputs}>
              <label className={s.inline}>
                <span aria-hidden>{t.cash}</span>
                <input className={`${ui.input} ${s.money}`} inputMode="numeric" aria-label={t.cash} value={cash} onChange={(e) => setCash(e.target.value)} />
                <span aria-hidden>{lang === 'en' ? '' : '元，'}</span>
              </label>
              <label className={s.inline}>
                <span aria-hidden>{t.floor}</span>
                <input className={`${ui.input} ${s.money}`} inputMode="numeric" aria-label={t.floor} value={floor} onChange={(e) => setFloor(e.target.value)} />
                <span aria-hidden>{lang === 'en' ? '' : '元。'}</span>
              </label>
              <div className={ui.chips} role="radiogroup" aria-label={t.strategy} onKeyDown={radioKeys}>
                {[true, false].map((v) => (
                  // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
                  <button type="button" key={String(v)} role="radio" aria-checked={keep === v} className={ui.chip} onClick={() => pickStrategy(v)}>
                    {v ? t.keep : t.zero}
                  </button>
                ))}
              </div>
            </div>
            <details className={s.details}>
              <summary>{t.quick}</summary>
              <div className={s.presets}>
                {(['usual', 'at', 'short', 'early'] as const).map((id) => (
                  <button type="button" key={id} className={ui.btnGhost} onClick={() => preset(id)} disabled={!sim && id !== 'usual' && id !== 'early'}>
                    <Zap size={14} aria-hidden /> {{ usual: t.presetUsual, at: t.presetAt, short: t.presetShort, early: t.presetEarly }[id]}
                  </button>
                ))}
              </div>
            </details>
            {!valid && (
              <p className={s.err} role="alert">
                <CircleAlert size={16} aria-hidden /> {t.invalid}
              </p>
            )}
          </Card>
        )}

        {sim && tab === 'overview' && (
          <Card aria-label={t.firstTopUp(modeName)} className={s.result}>
            <p className={s.kicker}>{t.firstTopUp(modeName)}</p>
            <p className={s.when} data-state={first ? 'need' : 'ok'}>
              {first ? (first.d === 0 ? t.beforeStart : when(first.d)) : t.enough}
            </p>
            <p className={`${s.amount} ${first ? s.bad : s.good}`}>{t.money(first?.amount ?? 0)}</p>
            <p className={s.explain}>{first ? t.explainNeed(first.before, sim.L) : t.explainOk(sim.L)}</p>
            {first && (
              <button type="button" className={s.link} onClick={() => openEvidence(first.d)}>
                {t.why}
              </button>
            )}
            <details className={s.details}>
              <summary>{t.compare}</summary>
              <p className={s.hint}>{t.compareNote}</p>
              <div className={s.compare}>
                {([
                  [sim.p, true],
                  [sim.z, false],
                ] as [DailySimulation, boolean][]).map(([m, buffer]) => (
                  <div key={String(buffer)} className={buffer === keep ? s.picked : undefined}>
                    <b>{buffer ? t.keep : t.zero}</b>
                    <span>
                      {t.needAtStart} <strong>{t.money(m.K)}</strong>
                    </span>
                    <small>{m.plan.length ? t.firstWith(when(m.plan[0]!.d), m.plan[0]!.amount) : t.noTopUp}</small>
                  </div>
                ))}
              </div>
            </details>
          </Card>
        )}

        {sim && (tab === 'overview' || tab === 'curve') && (
          <Card aria-label={t.curveTitle}>
            <div className={s.curveHead}>
              <SectionTitle icon={<ChartLine size={18} />}>{t.curveTitle}</SectionTitle>
              <button type="button" className={ui.btnGhost} aria-pressed={zoomed} disabled={!first} onClick={() => setZoomed((z) => !z)}>
                {zoomed ? t.zoomOut : t.zoomIn}
              </button>
            </div>
            <Curve sim={sim.chosen} other={keep ? sim.z : sim.p} u={u} L={sim.L} zoomed={zoomed && !!first} t={t} when={when} c={c} lang={lang} />
            <p className={s.hint}>{t.curveSummary(first ? t.curveFirst(when(first.d), first.before, first.after, first.amount) : t.explainOk(sim.L))}</p>
          </Card>
        )}

        {sim && tab === 'ledger' && (
          <Card aria-label={t.ledgerTitle}>
            <SectionTitle icon={<ListChecks size={18} />}>{t.ledgerTitle}</SectionTitle>
            <p className={s.verify}>
              <ShieldCheck size={16} aria-hidden /> {t.ledgerVerify(plan.length, sim.chosen.paid, sim.L)}
            </p>
            {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard-focusable */}
            <section className={s.tableWrap} tabIndex={0} aria-label={t.ledgerTitle}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th scope="col">{t.colWhen}</th>
                    <th scope="col">{t.colAmount}</th>
                    <th scope="col">{t.colAfter}</th>
                    <th scope="col">{t.colWhy}</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.length === 0 && (
                    <tr>
                      <td colSpan={4}>{t.noLedger}</td>
                    </tr>
                  )}
                  {plan.slice(pageNow * PAGE, pageNow * PAGE + PAGE).map((a) => (
                    <tr key={a.d}>
                      <th scope="row">{when(a.d)}</th>
                      <td>{a.amount.toLocaleString('zh-TW')}</td>
                      <td>{a.after.toLocaleString('zh-TW')}</td>
                      <td>
                        <button type="button" className={s.link} onClick={() => openEvidence(a.d)}>
                          {t.viewTx}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            {pages > 1 && (
              <div className={s.pager}>
                <button type="button" className={ui.btnGhost} disabled={pageNow === 0} onClick={() => setPage(pageNow - 1)}>
                  {t.prev}
                </button>
                <span aria-live="polite">{t.pageOf(pageNow + 1, pages, plan.length)}</span>
                <button type="button" className={ui.btnGhost} disabled={pageNow >= pages - 1} onClick={() => setPage(pageNow + 1)}>
                  {t.next}
                </button>
              </div>
            )}
          </Card>
        )}

        {sim && evidenceDay !== null && (tab === 'overview' || tab === 'ledger' || tab === 'curve') && (
          <Evidence ref={evidenceRef} d={evidenceDay} sim={sim.chosen} t={t} when={when} imported={!!origin} onClose={() => setEvidenceDay(null)} />
        )}

        {tab === 'risk' && (
          <>
            <Card aria-label={t.stressTitle}>
              <SectionTitle icon={<CalendarClock size={18} />}>{t.stressTitle}</SectionTitle>
              <p className={s.hint}>{t.stressCase}</p>
              <label className={ui.field}>
                <span>{t.stressFee}</span>
                <input className={`${ui.input} ${s.money}`} type="number" min={0} max={MAX} step={1} value={fee} onChange={(e) => setFee(e.target.value)} />
              </label>
              <p className={stress ? s.callout : s.err} role="status">
                {stress
                  ? t.stressResult(
                      dayLabel(217, lang),
                      stress.reserve.path[216]!.raw,
                      stress.reserve.plan.length ? t.stressTopUp(dayLabel(stress.reserve.plan[0]!.d, lang), stress.reserve.plan[0]!.amount) : t.stressNone,
                      stress.settle.plan.length ? t.stressTopUp(dayLabel(stress.settle.plan[0]!.d, lang), stress.settle.plan[0]!.amount) : t.stressNone,
                    )
                  : t.stressInvalid}
              </p>
            </Card>
            <Card aria-label={t.advanced}>
              <details className={s.details} open>
                <summary>{t.advanced}</summary>
                <p className={s.hint}>{t.advancedNote}</p>
                <label className={ui.field}>
                  <span>{t.alpha}</span>
                  <input className={`${ui.input} ${s.small}`} type="number" min={0} max={99} value={alpha} onChange={(e) => setAlpha(e.target.value)} />
                </label>
                <div className={s.scenarios}>
                  {scen.map((x, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: always three fixed scenarios, never reordered
                    <fieldset key={i} className={s.scenario}>
                      <legend>{t.scenario(i + 1)}</legend>
                      <label className={ui.field}>
                        <span>{t.scenarioAmount}</span>
                        <input
                          className={ui.input}
                          type="number"
                          min={0}
                          value={x.amount}
                          onChange={(e) => setScen((list) => list.map((y, j) => (j === i ? { ...y, amount: e.target.value } : y)))}
                        />
                      </label>
                      <label className={ui.field}>
                        <span>{t.scenarioWeight}</span>
                        <input
                          className={ui.input}
                          type="number"
                          min={0}
                          max={100}
                          value={x.weight}
                          onChange={(e) => setScen((list) => list.map((y, j) => (j === i ? { ...y, weight: e.target.value } : y)))}
                        />
                      </label>
                    </fieldset>
                  ))}
                </div>
                <p className={risk ? s.callout : s.err} role="status">
                  {!valid ? t.invalid : risk ? t.riskResult(risk.weighted, risk.failing, risk.failWeight, risk.target) : t.riskInvalid}
                </p>
                <p className={s.hint}>{t.riskCaveat}</p>
              </details>
            </Card>
            <Card aria-label={t.conditions}>
              <details className={s.details} open>
                <summary>{t.conditions}</summary>
                <p className={s.hint}>{t.conditionsNote}</p>
                <div className={s.checks}>
                  {OPTIONAL_CATEGORIES.map((k) => (
                    <label key={k} className={s.check}>
                      <input
                        type="checkbox"
                        checked={opts[k] !== false}
                        onChange={(e) => {
                          setOpts((o) => ({ ...o, [k]: e.target.checked }));
                          record(t.logChanged(k));
                        }}
                      />
                      {t.options[k]}
                    </label>
                  ))}
                </div>
                <div className={s.inputs}>
                  <label className={ui.field}>
                    <span>{t.extraDay}</span>
                    <input className={`${ui.input} ${s.small}`} type="number" min={1} max={365} value={extraDay} onChange={(e) => setExtraDay(e.target.value)} />
                  </label>
                  <label className={ui.field}>
                    <span>{t.extraAmount}</span>
                    <input className={`${ui.input} ${s.money}`} type="number" min={0} max={MAX} value={extra} onChange={(e) => setExtra(e.target.value)} />
                  </label>
                </div>
                {!valid && (
                  <p className={s.err} role="alert">
                    <CircleAlert size={16} aria-hidden /> {t.invalid}
                  </p>
                )}
              </details>
            </Card>
          </>
        )}

        {tab === 'tools' && (
          <>
            <Card aria-label={t.dataTitle}>
              <SectionTitle icon={<FileSpreadsheet size={18} />}>{t.dataTitle}</SectionTitle>
              <p className={s.hint}>{t.dataNote}</p>
              <label className={ui.field}>
                <span>{t.dataSource}</span>
                <select
                  className={ui.input}
                  value={useLocal && local ? 'local' : 'demo'}
                  onChange={(e) => {
                    setUseLocal(e.target.value === 'local');
                    setEvidenceDay(null);
                    setZoomed(false);
                  }}
                >
                  <option value="demo">{t.dataDemo}</option>
                  <option value="local" disabled={!local}>
                    {t.dataLocal}
                  </option>
                </select>
              </label>
              <label className={ui.field}>
                <span>{t.pickFile}</span>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(e) => void loadFile(e.target.files?.[0])}
                />
              </label>
              {status && (
                <p className={s.status} role="status">
                  <Info size={14} aria-hidden /> {status}
                </p>
              )}
              <div className={s.presets}>
                <button type="button" className={ui.btnGhost} disabled={!local || busy} onClick={() => void exportXlsx()}>
                  <FileSpreadsheet size={16} aria-hidden /> {t.exportXlsx}
                </button>
                <button
                  type="button"
                  className={ui.btnGhost}
                  disabled={!local}
                  onClick={() => local && download('首年準備金-個案相對日展示.csv', daysToCsv(redactDays(local.days)), 'text/csv;charset=utf-8')}
                >
                  <Download size={16} aria-hidden /> {t.exportRedacted}
                </button>
                <button type="button" className={ui.btnGhost} onClick={() => download('首年準備金-合成案例.csv', daysToCsv(FIRST_YEAR_DEMO_DAYS), 'text/csv;charset=utf-8')}>
                  <Download size={16} aria-hidden /> {t.exportDemo}
                </button>
                {local && (
                  <button type="button" className={ui.btnGhost} onClick={backToDemo}>
                    <Wallet size={16} aria-hidden /> {t.backToDemo}
                  </button>
                )}
              </div>
              <p className={s.hint}>{t.exportXlsxNote}</p>
            </Card>
            <Card aria-label={t.testTitle}>
              <SectionTitle icon={<Timer size={18} />}>{t.testTitle}</SectionTitle>
              <p className={s.hint}>{t.testNote}</p>
              <div className={s.presets}>
                <button
                  type="button"
                  className={ui.btnGhost}
                  onClick={() => {
                    started.current = Date.now();
                    log.current = [t.logStarted];
                    setTestMsg(t.testRunning);
                  }}
                >
                  {t.testStart}
                </button>
                <button
                  type="button"
                  className={ui.btnGhost}
                  onClick={() => {
                    if (!started.current) return;
                    record(t.logFinished);
                    setTestMsg(t.testDone(Math.round((Date.now() - started.current) / 1000)));
                    started.current = 0;
                  }}
                >
                  {t.testFinish}
                </button>
              </div>
              {testMsg && (
                <p className={s.status} role="status">
                  {testMsg}
                </p>
              )}
              <label className={ui.field}>
                <span>{t.testNotes}</span>
                <textarea className={ui.input} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
              <button
                type="button"
                className={ui.btnGhost}
                onClick={() => download('首次使用測試.txt', `${log.current.join('\n')}\n${t.logObs}${notes}`, 'text/plain;charset=utf-8')}
              >
                <Download size={16} aria-hidden /> {t.testSave}
              </button>
            </Card>
          </>
        )}
      </div>
      <p className={ui.disclaimer}>{t.disclaimer}</p>
    </>
  );
}

function Curve(props: {
  sim: DailySimulation;
  other: DailySimulation;
  u: number;
  L: number;
  zoomed: boolean;
  t: YearText;
  when: (d: number) => string;
  c: ReturnType<typeof useThemeColors>;
  lang: Lang;
}) {
  const { sim, u, L, zoomed, t, when, c, lang } = props;
  const first = sim.plan[0];
  const at = first?.d ?? 0;
  const lo = zoomed ? Math.max(0, at - 14) : 0;
  const hi = zoomed ? Math.min(365, at + 14) : 365;
  const rows = [{ d: 0, raw: u, funded: Math.max(u, L) }, ...sim.path.map((p) => ({ d: p.d, raw: p.raw, funded: p.funded }))].slice(lo, hi + 1);
  const short = (v: number) => (Math.abs(v) >= 10000 ? (lang === 'en' ? `${Math.round(v / 1000)}k` : `${+(v / 10000).toFixed(1)}萬`) : v.toLocaleString('zh-TW'));
  const label = first ? t.curveFirst(when(first.d), first.before, first.after, first.amount) : t.explainOk(L);
  return (
    <>
      <ul className={s.legend} aria-hidden>
        <li data-k="raw">{t.legendRaw}</li>
        <li data-k="funded">{t.legendFunded}</li>
        <li data-k="floor">{t.legendFloor}</li>
      </ul>
      <div className={s.chart} role="img" aria-label={`${t.curveTitle}. ${label}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 22, right: 14, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={c['--wl-border']} strokeDasharray="3 6" vertical={false} />
            <XAxis
              dataKey="d"
              type="number"
              domain={[lo, hi]}
              tickFormatter={(d) => (d ? (lang === 'en' ? `Day ${d}` : `第 ${d} 天`) : lang === 'en' ? 'Start' : '期初')}
              tick={{ fill: c['--wl-text-muted'], fontSize: 11 }}
              stroke={c['--wl-border']}
            />
            <YAxis tickFormatter={short} tick={{ fill: c['--wl-text-muted'], fontSize: 11 }} stroke={c['--wl-border']} width={48} />
            <Tooltip
              contentStyle={{ background: c['--wl-bg-elevated'], border: `1px solid ${c['--wl-border']}`, borderRadius: 12, color: c['--wl-text'] }}
              labelFormatter={(d) => when(Number(d))}
              formatter={(v, name) => [t.money(Number(v)), name === 'raw' ? t.legendRaw : t.legendFunded]}
            />
            <ReferenceLine y={L} stroke={c['--wl-sunrise-strong']} strokeDasharray="2 4" />
            {first && <ReferenceLine x={at} stroke={c['--wl-text-muted']} strokeDasharray="2 5" label={{ value: when(at).split('（')[0]!.split(' (')[0]!, position: 'top', fill: c['--wl-alert'], fontSize: 11 }} />}
            <Line type="stepAfter" dataKey="raw" stroke={c['--wl-text-muted']} strokeWidth={1.8} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            <Line type="stepAfter" dataKey="funded" stroke={c['--wl-leaf']} strokeWidth={3.2} dot={false} isAnimationActive={false} />
            {first && <ReferenceDot x={at} y={first.before} r={5} fill={c['--wl-bg-elevated']} stroke={c['--wl-alert']} strokeWidth={2} />}
            {first && <ReferenceDot x={at} y={first.after} r={5} fill={c['--wl-alert']} stroke={c['--wl-bg-elevated']} />}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

function Evidence(props: {
  ref: Ref<HTMLElement>;
  d: number;
  sim: DailySimulation;
  t: YearText;
  when: (d: number) => string;
  imported: boolean;
  onClose: () => void;
}) {
  const { ref, d, sim, t, when, imported, onClose } = props;
  const payment = sim.plan.find((p) => p.d === d);
  const entries = d === 0 ? [] : (sim.path[d - 1]?.entries ?? []);
  return (
    <section ref={ref} className={s.evidence} tabIndex={-1} aria-label={t.evidenceTitle(when(d))}>
      <div className={s.curveHead}>
        <h3>{t.evidenceTitle(when(d))}</h3>
        <button type="button" className={ui.btnGhost} onClick={onClose} aria-label={t.close}>
          <X size={16} aria-hidden />
        </button>
      </div>
      {entries.length === 0 && <p>{t.evidenceStart}</p>}
      {entries.map(([key, value, ref_, grade, src], i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a day's entries are a fixed list; the same category can repeat
        <div key={i} className={s.evRow}>
          <div>
            {t.categories[key] ?? key}
            <small>
              {grade ?? t.demoGrade} · {imported ? ref_ : (ref_ ?? t.demoRef)}
            </small>
            {src && (
              <details>
                <summary>{t.sourceRow(src.sheet, src.rowNumber)}</summary>
                <dl className={s.srcFields}>
                  {Object.entries(src.values).map(([col, v]) => (
                    <div key={col}>
                      <dt>{src.headers[col] || col}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </div>
          <strong>
            {value < 0 ? t.cashIn : t.cashOut} {t.money(Math.abs(value))}
          </strong>
        </div>
      ))}
      {payment && (
        <>
          <p className={s.balRow}>
            {t.before}
            <b>{t.money(payment.before)}</b>
          </p>
          <p className={s.balRow}>
            {t.after}
            <b>{t.money(payment.after)}</b>
          </p>
          <p className={s.payRow}>
            {t.toAdd}
            <strong>{t.money(payment.amount)}</strong>
          </p>
        </>
      )}
    </section>
  );
}
