import { useEffect, useMemo, useState, type SubmitEvent, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Activity, Droplet, HeartPulse, Plus, RotateCcw, ShieldAlert, Sprout, TrendingDown, TrendingUp } from 'lucide-react';
import { CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiGet, apiPost, loadLocal, num, pickArray, saveLocal, seed, todayISO, type Lang } from './shared/api';
import { Card, OfflineNote, Page, PageHero, SectionTitle, SourceTag, ui } from './shared/ui';
import { useThemeColors } from './shared/useThemeColors';
import s from './labs/labs.module.css';
import LongTermChart from './labs/LongTermChart';
import ReferenceBadge from '../../components/ReferenceBadge';

interface Point {
  day: number;
  date?: string;
  wbc: number | null;
  hb: number | null;
  plt: number | null;
  transfusion?: string;
}
type Key = 'wbc' | 'hb' | 'plt';

const D0 = seed.bloodCounts.transplantDay0;
/** 成人正常值範圍，取自 xiaolu.json labHistory.referenceRanges（醫院檢驗單上的參考值）。 */
export const RANGE = seed.labHistory.referenceRanges;
/** 「移植前後」圖只畫 D-8 到 D+20；更晚的紀錄畫在長期趨勢圖。 */
const WIN: [number, number] = [-8, 20];
const inWin = (ps: Point[]) => ps.filter((p) => p.day >= WIN[0] && p.day <= WIN[1]);
export const rangeStatus = (k: Key, v: number | null): 'low' | 'high' | 'ok' | null =>
  v == null ? null : v < RANGE[k].low ? 'low' : v > RANGE[k].high ? 'high' : 'ok';
const SEED_SERIES: Point[] = seed.bloodCounts.series.map((p) => ({ ...p, transfusion: 'transfusion' in p ? p.transfusion : undefined }));

const T = {
  'zh-TW': {
    eyebrow: '血球',
    title: '重生曲線',
    lead: '移植後的頭兩週，血球先掉到谷底，再一點一點長回來。這是小盧的真實紀錄。',
    statNadir: '白血球最低',
    statNadirSub: 'D+4 到 D+8',
    statBack: 'D+12 長回來',
    statBackSub: '白血球 / µL',
    statTx: '次血小板輸血',
    statTxSub: 'D+4、D+8、D+10',
    chartTitle: '移植前後 20 天',
    chartHint: '白血球和血小板用「對數刻度」：每往上一格就是 10 倍，才看得到從 20 長回 5,100 的變化。',
    replay: '重播',
    nadir: '谷底',
    engraft: '長回來了',
    d0: '移植日',
    tx: '輸血小板',
    names: { wbc: '白血球', hb: '血紅素', plt: '血小板' },
    day: (d: number) => (d === 0 ? 'D0 移植日' : d > 0 ? `D+${d}` : `D${d}`),
    scrub: '拖拉看每一天',
    whatTitle: '這三個數字在說什麼',
    explain: {
      wbc: { what: '身體的守衛，負責打細菌和病毒。', low: '太低時很容易感染。' },
      hb: { what: '把氧氣送到全身。', low: '太低時容易覺得累、沒力氣。' },
      plt: { what: '幫忙止血的小碎片。', low: '太低時容易瘀青、流血不止。' },
    },
    precautions: '這段時間要特別注意',
    erTitle: '出現這些情況，請立即就醫或聯絡病房',
    addTitle: '新增一筆檢驗',
    addHint: '照檢驗單抄就好。白血球、血小板單位是 /µL；檢驗單寫 3.46 k/µL 也可以直接填 3.46，會自動乘 1,000。',
    date: '抽血日期',
    save: '加進曲線',
    saved: '已加入',
    status: { low: '偏低', rising: '正在回升', ok: '' },
    vs: { low: '低於正常', high: '高於正常', ok: '正常範圍' },
    rangeNote: '淡色帶是成人正常範圍：白血球 3,250–9,160 /µL、血紅素 13.1–17.2 g/dL（男性）、血小板 150,000–378,000 /µL。',
    later: (n: number) => `有 ${n} 筆紀錄在移植第 20 天之後，畫在下面的「從確診到今天」。`,
    units: { wbc: '/µL', hb: 'g/dL', plt: '/µL' },
    source: '移植血球紀錄表',
  },
  en: {
    eyebrow: 'Blood counts',
    title: 'The rebirth curve',
    lead: 'In the first two weeks after transplant, counts fall to rock bottom and then grow back, bit by bit. This is Lu\'s real record.',
    statNadir: 'Lowest white count',
    statNadirSub: 'D+4 to D+8',
    statBack: 'Back by D+12',
    statBackSub: 'white cells / µL',
    statTx: 'platelet transfusions',
    statTxSub: 'D+4, D+8, D+10',
    chartTitle: '20 days around the transplant',
    chartHint: 'White cells and platelets use a log scale — each step up is 10×, so you can see 20 grow back to 5,100.',
    replay: 'Replay',
    nadir: 'Low point',
    engraft: 'Recovery',
    d0: 'Transplant',
    tx: 'Platelet transfusion',
    names: { wbc: 'White cells', hb: 'Haemoglobin', plt: 'Platelets' },
    day: (d: number) => (d === 0 ? 'D0 transplant' : d > 0 ? `D+${d}` : `D${d}`),
    scrub: 'Drag through the days',
    whatTitle: 'What these numbers mean',
    explain: {
      wbc: { what: 'The body\'s guards against bacteria and viruses.', low: 'When low, infections come easily.' },
      hb: { what: 'Carries oxygen around the body.', low: 'When low, you feel tired and weak.' },
      plt: { what: 'Tiny pieces that help stop bleeding.', low: 'When low, you bruise and bleed easily.' },
    },
    precautions: 'Take extra care during this time',
    erTitle: 'Seek care or call the ward right away if you notice',
    addTitle: 'Add a lab result',
    addHint: 'Copy it from the lab slip. White cells and platelets are /µL; if the slip says 3.46 k/µL you can type 3.46 and it is multiplied by 1,000.',
    date: 'Test date',
    save: 'Add to curve',
    saved: 'Added',
    status: { low: 'Low', rising: 'Rising', ok: '' },
    vs: { low: 'Below normal', high: 'Above normal', ok: 'Normal range' },
    rangeNote: 'Shaded bands are adult normal ranges: white cells 3,250–9,160 /µL, haemoglobin 13.1–17.2 g/dL (male), platelets 150,000–378,000 /µL.',
    later: (n: number) => `${n} result(s) fall after day 20 and are drawn in “From diagnosis to today” below.`,
    units: { wbc: '/µL', hb: 'g/dL', plt: '/µL' },
    source: 'Transplant blood-count record',
  },
} as const;

function dayFromDate(date: string): number {
  const a = new Date(`${D0}T00:00:00`).getTime();
  const b = new Date(`${date}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function normalizeLabs(json: unknown): Point[] | null {
  const arr = pickArray(json, 'labs', 'items', 'data');
  if (!arr?.length) return null;
  const pts: Point[] = [];
  for (const raw of arr) {
    const r = raw as Record<string, unknown>;
    const date = typeof r.date === 'string' ? r.date : undefined;
    const day = num(r.dayOffset) ?? num(r.day_offset) ?? num(r.day) ?? (date ? dayFromDate(date) : null);
    if (day == null) continue;
    const seedPt = SEED_SERIES.find((p) => p.day === day);
    pts.push({ day, date, wbc: num(r.wbc), hb: num(r.hb), plt: num(r.plt), transfusion: (r.transfusion as string | undefined) ?? seedPt?.transfusion });
  }
  return pts.length ? pts.sort((a, b) => a.day - b.day) : null;
}

const fmtLog = (v: number) => (v >= 1000 ? `${v / 1000}k` : String(v));
const fmt = (v: number | null, k: Key) => (v == null ? '—' : k === 'hb' ? v.toFixed(1) : v.toLocaleString());

export default function LabsPage({ circleId, lang }: { circleId: string; lang: 'zh-TW' | 'en' }) {
  const t = T[lang];
  const c = useThemeColors();
  const reduce = useReducedMotion();
  const localKey = `wl-labs-${circleId}`;
  const [series, setSeries] = useState<Point[]>(SEED_SERIES);
  const [offline, setOffline] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [show, setShow] = useState<Record<Key, boolean>>({ wbc: true, plt: true, hb: false });
  const [play, setPlay] = useState(0);
  const [sel, setSel] = useState(SEED_SERIES.length - 1);
  // 這次開頁後使用者自己新增的紀錄。載入回來時以它們為準，避免載入完成蓋掉剛新增的那筆。
  const added = useRef<Point[]>([]);

  useEffect(() => {
    let alive = true;
    apiGet(`/circles/${encodeURIComponent(circleId)}/labs`).then((json) => {
      if (!alive) return;
      const list = normalizeLabs(json);
      // json 為 null 才是後端連不上；後端在線但還沒有資料時，以示範曲線當範例並明確標示。
      if (json === null) setOffline(true);
      else if (!list) setEmpty(true);
      const base = list ?? SEED_SERIES;
      // 在載入完成時才讀本機紀錄，才會包含載入期間新增的資料
      const extra = loadLocal<Point[]>(localKey, []);
      const mine = added.current;
      const merged = [...base, ...extra.filter((e) => !base.some((b) => b.day === e.day))]
        .filter((p) => !mine.some((m) => m.day === p.day))
        .concat(mine)
        .sort((a, b) => a.day - b.day);
      setSeries(merged);
      const win = inWin(merged);
      const last = mine.at(-1);
      const pick = last ? win.findIndex((p) => p.day === last.day) : win.findIndex((p) => p.day === 12);
      setSel(pick >= 0 ? pick : win.length - 1);
    });
    return () => {
      alive = false;
    };
  }, [circleId, localKey]);

  const sorted = inWin(series);
  const later = series.filter((p) => p.day > WIN[1] && p.date);
  const point = sorted[Math.min(sel, sorted.length - 1)];
  const nadir = useMemo(() => sorted.filter((p) => p.wbc != null).reduce((m, p) => (p.wbc! < m.wbc! ? p : m), sorted[0]), [sorted]);
  const latestWbc = sorted.find((p) => p.day === 12 && p.wbc != null) ?? [...sorted].reverse().find((p) => p.wbc != null);
  const transfusions = sorted.filter((p) => p.transfusion);
  const minDay = Math.min(-8, ...sorted.map((p) => p.day));
  const maxDay = Math.max(12, ...sorted.map((p) => p.day));
  const ticks = Array.from({ length: Math.floor((maxDay - minDay) / 4) + 1 }, (_, i) => minDay + i * 4);
  const dur = reduce ? 0 : 1800;
  const colors: Record<Key, string> = { wbc: c['--wl-sunrise'], plt: c['--wl-sky'], hb: c['--wl-rose'] };

  const prev = sorted[Math.max(0, sel - 1)];
  const trend = point && prev && point.wbc != null && prev.wbc != null && sel > 0 ? (point.wbc > prev.wbc ? 'up' : point.wbc < prev.wbc ? 'down' : 'flat') : 'flat';

  const counter = (v: number) => (reduce ? v.toLocaleString() : <CountUp to={v} />);

  return (
    <Page>
      <PageHero icon={<Sprout size={26} />} eyebrow={t.eyebrow} title={t.title} lead={t.lead} tone="leaf">
        <div className={s.stats}>
          <div className={s.stat}>
            <span className={`${s.statNum} ${s.alert}`}>{counter(nadir?.wbc ?? 0)}</span>
            <span className={s.statLabel}>{t.statNadir}</span>
            <span className={s.statSub}>{t.statNadirSub}</span>
          </div>
          <div className={s.stat}>
            <span className={`${s.statNum} ${s.leaf}`}>{counter(latestWbc?.wbc ?? 0)}</span>
            <span className={s.statLabel}>{t.statBack}</span>
            <span className={s.statSub}>{t.statBackSub}</span>
          </div>
          <div className={s.stat}>
            <span className={`${s.statNum} ${s.rose}`}>{transfusions.length}</span>
            <span className={s.statLabel}>{t.statTx}</span>
            <span className={s.statSub}>{t.statTxSub}</span>
          </div>
        </div>
      </PageHero>

      <OfflineNote lang={lang} show={offline} />
      <ReferenceBadge show={empty} />
      {empty && (
        <p className={ui.hint} role="status">
          {lang === 'zh-TW' ? '照護圈還沒有檢驗紀錄。下面先用小盧的示範曲線說明怎麼看，你可以在下方加入自己的數值。' : 'No lab results in this circle yet. The curve below is Lu’s demo data; add your own values below.'}
        </p>
      )}

      <Card aria-label={t.chartTitle}>
        <div className={s.chartHead}>
          <SectionTitle icon={<Activity size={18} />} hint={t.chartHint}>
            {t.chartTitle}
          </SectionTitle>
          <button type="button" className={ui.btnGhost} onClick={() => setPlay((n) => n + 1)} aria-label={t.replay}>
            <RotateCcw size={16} aria-hidden /> <span className={s.hideXs}>{t.replay}</span>
          </button>
        </div>
        <div className={ui.chips}>
          {(['wbc', 'plt', 'hb'] as Key[]).map((k) => (
            <button type="button"
              key={k}
              className={`${ui.chip} ${s.seriesChip}`}
              aria-pressed={show[k]}
              style={{ ['--series' as string]: colors[k] }}
              onClick={() => setShow((v) => ({ ...v, [k]: !v[k] }))}
            >
              <span className={s.swatch} aria-hidden /> {t.names[k]}
            </button>
          ))}
        </div>

        <div className={s.chart} role="img" aria-label={`${t.names.wbc}: ${sorted.map((p) => `${t.day(p.day)} ${fmt(p.wbc, 'wbc')}`).join('，')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart key={play} data={sorted} margin={{ top: 24, right: show.hb ? 8 : 28, bottom: 4, left: -8 }}>
              <CartesianGrid stroke={c['--wl-border']} strokeDasharray="3 6" vertical={false} />
              {show.wbc && <ReferenceArea yAxisId="log" y1={RANGE.wbc.low} y2={RANGE.wbc.high} fill={colors.wbc} fillOpacity={0.12} stroke={colors.wbc} strokeOpacity={0.35} strokeDasharray="4 4" />}
              {show.plt && <ReferenceArea yAxisId="log" y1={RANGE.plt.low} y2={RANGE.plt.high} fill={colors.plt} fillOpacity={0.12} stroke={colors.plt} strokeOpacity={0.35} strokeDasharray="4 4" />}
              {show.hb && <ReferenceArea yAxisId="hb" y1={RANGE.hb.low} y2={RANGE.hb.high} fill={colors.hb} fillOpacity={0.1} stroke={colors.hb} strokeOpacity={0.35} strokeDasharray="4 4" />}
              <ReferenceArea yAxisId="log" x1={4} x2={8} fill={c['--wl-alert']} fillOpacity={0.08} label={{ value: t.nadir, position: 'insideTop', fill: c['--wl-alert'], fontSize: 12, fontWeight: 700 }} />
              <ReferenceArea yAxisId="log" x1={10} x2={12} fill={c['--wl-leaf']} fillOpacity={0.12} label={{ value: t.engraft, position: 'top', fill: c['--wl-leaf'], fontSize: 12, fontWeight: 700 }} />
              <ReferenceLine yAxisId="log" x={0} stroke={c['--wl-gold']} strokeWidth={2} label={{ value: t.d0, position: 'insideBottomRight', fill: c['--wl-text-muted'], fontSize: 11 }} />
              {point && <ReferenceLine yAxisId="log" x={point.day} stroke={c['--wl-text-muted']} strokeDasharray="2 4" />}
              <XAxis
                dataKey="day"
                type="number"
                domain={[minDay, maxDay]}
                ticks={ticks}
                tickFormatter={(d: number) => (d === 0 ? 'D0' : d > 0 ? `+${d}` : String(d))}
                tick={{ fill: c['--wl-text-muted'], fontSize: 11 }}
                stroke={c['--wl-border']}
                interval={0}
              />
              <YAxis
                yAxisId="log"
                scale="log"
                domain={[10, 400000]}
                ticks={[10, 100, 1000, 10000, 100000]}
                tickFormatter={fmtLog}
                allowDataOverflow
                tick={{ fill: c['--wl-text-muted'], fontSize: 11 }}
                stroke={c['--wl-border']}
                width={42}
              />
              <YAxis yAxisId="hb" orientation="right" domain={[6, 18]} hide={!show.hb} tick={{ fill: c['--wl-text-muted'], fontSize: 11 }} stroke={c['--wl-border']} width={30} />
              <Tooltip
                contentStyle={{ background: c['--wl-bg-elevated'], border: `1px solid ${c['--wl-border']}`, borderRadius: 12, color: c['--wl-text'] }}
                labelFormatter={(d) => t.day(Number(d))}
                formatter={(v, name) => {
                  const k = name as Key;
                  return [`${fmt(Number(v), k)} ${t.units[k]}`, t.names[k]];
                }}
              />
              {show.plt && (
                <Line yAxisId="log" type="monotone" dataKey="plt" name="plt" stroke={colors.plt} strokeWidth={3} dot={{ r: 3, fill: colors.plt }} animationDuration={dur} connectNulls />
              )}
              {show.hb && (
                <Line yAxisId="hb" type="monotone" dataKey="hb" name="hb" stroke={colors.hb} strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3, fill: colors.hb }} animationDuration={dur} connectNulls />
              )}
              {show.wbc && (
                <Line yAxisId="log" type="monotone" dataKey="wbc" name="wbc" stroke={colors.wbc} strokeWidth={3.5} dot={{ r: 4, fill: colors.wbc }} activeDot={{ r: 7 }} animationDuration={dur} connectNulls />
              )}
              {show.plt &&
                transfusions.map((p) =>
                  p.plt != null ? (
                    <ReferenceDot key={`tx${p.day}`} yAxisId="log" x={p.day} y={p.plt} r={7} fill={c['--wl-rose']} stroke={c['--wl-bg-elevated']} strokeWidth={2} />
                  ) : null,
                )}
              {show.wbc && nadir?.wbc != null && (
                <ReferenceDot yAxisId="log" x={nadir.day} y={nadir.wbc} r={0} label={{ value: `${nadir.wbc}`, position: 'bottom', fill: c['--wl-alert'], fontSize: 13, fontWeight: 800 }} />
              )}
              {show.wbc && latestWbc?.wbc != null && (
                <ReferenceDot yAxisId="log" x={latestWbc.day} y={latestWbc.wbc} r={0} label={{ value: latestWbc.wbc.toLocaleString(), position: 'top', fill: c['--wl-leaf'], fontSize: 13, fontWeight: 800 }} />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className={s.legendTx}>
          <span className={s.txDot} aria-hidden /> {t.tx}
          <SourceTag>{t.source}</SourceTag>
        </p>
        <p className={s.rangeNote}>{t.rangeNote}</p>
        {later.length > 0 && <p className={s.rangeNote}>{t.later(later.length)}</p>}

        {point && (
          <div className={s.scrub}>
            <label className={s.scrubLabel}>
              <span>{t.scrub}</span>
              <input type="range" min={0} max={sorted.length - 1} value={sel} onChange={(e) => setSel(Number(e.target.value))} className={s.range} aria-valuetext={t.day(point.day)} />
            </label>
            <motion.div key={point.day} className={s.dayCard} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
              <div className={s.dayHead}>
                <strong>{t.day(point.day)}</strong>
                {point.date && <span className={s.muted}>{point.date}</span>}
                {trend === 'up' && <TrendingUp size={18} className={s.leaf} aria-label={t.status.rising} />}
                {trend === 'down' && <TrendingDown size={18} className={s.alert} aria-hidden />}
                {point.transfusion && (
                  <span className={s.txTag}>
                    <Droplet size={12} aria-hidden /> {t.tx}
                  </span>
                )}
              </div>
              <dl className={s.dayVals}>
                {(['wbc', 'hb', 'plt'] as Key[]).map((k) => (
                  <div key={k}>
                    <dt>{t.names[k]}</dt>
                    <dd style={{ color: colors[k] }}>
                      {fmt(point[k], k)} <small>{t.units[k]}</small>
                    </dd>
                    {rangeStatus(k, point[k]) && <dd className={s.vs} data-vs={rangeStatus(k, point[k])}>{t.vs[rangeStatus(k, point[k])!]}</dd>}
                  </div>
                ))}
              </dl>
            </motion.div>
          </div>
        )}
      </Card>

      <ReferenceBadge />
      <LongTermChart lang={lang} extra={later} />

      <Card aria-label={t.whatTitle}>
        <SectionTitle icon={<HeartPulse size={18} />}>{t.whatTitle}</SectionTitle>
        <div className={s.explainGrid}>
          {(['wbc', 'hb', 'plt'] as Key[]).map((k) => (
            <article key={k} className={s.explain} style={{ ['--series' as string]: colors[k] }}>
              <h3>
                <span className={s.swatch} aria-hidden /> {t.names[k]}
              </h3>
              <p>{t.explain[k].what}</p>
              <p className={s.low}>{t.explain[k].low}</p>
            </article>
          ))}
        </div>
        <div className={s.precaution}>
          <h3>
            <ShieldAlert size={18} aria-hidden /> {t.precautions}
          </h3>
          <ul>
            {seed.nutrition.avoid
              .filter((a) => a.id === 'raw')
              .map((a) => (
                <li key={a.id}>
                  {lang === 'zh-TW' ? `避免${a.zh}：${a.reasonZh}` : `Avoid ${a.en.toLowerCase()}: ${a.reasonEn.toLowerCase()}`}
                </li>
              ))}
          </ul>
          <p className={s.erTitle}>{t.erTitle}</p>
          <ul className={s.erList}>
            {seed.redFlags
              .filter((f) => f.level === 'er')
              .map((f) => (
                <li key={f.en}>{lang === 'zh-TW' ? f.zh : f.en}</li>
              ))}
          </ul>
        </div>
      </Card>

      <LabForm
        lang={lang}
        onAdd={(p) => {
          added.current = [...added.current.filter((x) => x.day !== p.day), p];
          const next = [...series.filter((x) => x.day !== p.day), p].sort((a, b) => a.day - b.day);
          setSeries(next);
          const idx = inWin(next).findIndex((x) => x.day === p.day);
          if (idx >= 0) setSel(idx);
          else window.setTimeout(() => document.getElementById('labs-longterm')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
          const extra = loadLocal<Point[]>(localKey, []).filter((x) => x.day !== p.day);
          saveLocal(localKey, [...extra, p]);
          void apiPost(`/circles/${encodeURIComponent(circleId)}/labs`, { date: p.date, dayOffset: p.day, wbc: p.wbc, hb: p.hb, plt: p.plt });
        }}
      />
    </Page>
  );
}

function CountUp({ to }: { to: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 1200);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{v.toLocaleString()}</>;
}

function LabForm({ lang, onAdd }: { lang: Lang; onAdd: (p: Point) => void }) {
  const t = T[lang];
  const [date, setDate] = useState(todayISO());
  const [wbc, setWbc] = useState('');
  const [hb, setHb] = useState('');
  const [plt, setPlt] = useState('');
  const [done, setDone] = useState(false);
  const day = dayFromDate(date);
  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    // 檢驗單常用 k/µL（例如 3.46）；白血球小於 200、血小板小於 2,000 視為 k/µL，乘 1,000 換成 /µL。
    const perUl = (v: string, kLimit: number) => (v ? (Number(v) < kLimit ? Math.round(Number(v) * 1000) : Number(v)) : null);
    const p: Point = { day, date, wbc: perUl(wbc, 200), hb: hb ? Number(hb) : null, plt: perUl(plt, 2000) };
    if (p.wbc == null && p.hb == null && p.plt == null) return;
    onAdd(p);
    setDone(true);
    setWbc('');
    setHb('');
    setPlt('');
    window.setTimeout(() => setDone(false), 2000);
  };
  return (
    <Card aria-label={t.addTitle}>
      <SectionTitle icon={<Plus size={18} />} hint={t.addHint}>
        {t.addTitle}
      </SectionTitle>
      <form className={s.form} onSubmit={submit}>
        <label className={ui.field}>
          {t.date} <span className={s.muted}>({t.day(day)})</span>
          <input className={ui.input} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <div className={s.formRow}>
          <label className={ui.field}>
            {t.names.wbc} <small>{t.units.wbc}</small>
            <input className={ui.input} inputMode="decimal" type="number" min={0} step="any" value={wbc} onChange={(e) => setWbc(e.target.value)} />
          </label>
          <label className={ui.field}>
            {t.names.hb} <small>{t.units.hb}</small>
            <input className={ui.input} inputMode="decimal" type="number" min={0} step="0.1" value={hb} onChange={(e) => setHb(e.target.value)} />
          </label>
          <label className={ui.field}>
            {t.names.plt} <small>{t.units.plt}</small>
            <input className={ui.input} inputMode="decimal" type="number" min={0} step="any" value={plt} onChange={(e) => setPlt(e.target.value)} />
          </label>
        </div>
        <button className={ui.btn} type="submit">
          <Plus size={16} aria-hidden /> {done ? t.saved : t.save}
        </button>
      </form>
    </Card>
  );
}
