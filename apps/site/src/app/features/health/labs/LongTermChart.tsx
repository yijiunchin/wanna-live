import { useMemo } from 'react';
import { useReducedMotion } from 'motion/react';
import { CalendarRange, Dna } from 'lucide-react';
import { CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { seed } from '../shared/api';
import { Card, SectionTitle, SourceTag } from '../shared/ui';
import { useThemeColors } from '../shared/useThemeColors';
import s from './labs.module.css';

/** 從確診到最近一次抽血的白血球與血小板（對數刻度），資料來自 xiaolu.json 的 labHistory。 */
const DAY = 86_400_000;
const ts = (d: string) => Date.parse(`${d}T00:00:00Z`);
const SEED_DATA = seed.labHistory.series.map((p) => ({ ...p, t: ts(p.date) as number }));
const RANGE = seed.labHistory.referenceRanges;
type Extra = { date?: string; wbc: number | null; hb: number | null; plt: number | null };
const STAYS = seed.nhiUsage.inpatientStays.filter((x) => ts(x.to) - ts(x.from) > 7 * DAY);
const D0 = ts(seed.bloodCounts.transplantDay0);
const FIRST_CLEAR = seed.labHistory.molecular.find((m) => m.test === 'BCR-ABL1' && m.result === 'not-detected');

const T = {
  'zh-TW': {
    title: '從確診到今天',
    hint: '一年多、76 次抽血。灰色區塊是三次長住院，淡色帶是成人正常範圍。白血球和血小板一樣用對數刻度。',
    names: { wbc: '白血球', plt: '血小板' },
    stay: '住院',
    d0: '移植',
    clear: '癌細胞基因測不到',
    molTitle: '癌細胞基因與捐贈者比對',
    test: { 'BCR-ABL1': 'BCR-ABL1 癌細胞基因', STR: 'STR 捐贈者比對' } as Record<string, string>,
    result: { detected: '測得到', 'not-detected': '測不到', donor: '和捐贈者一致' } as Record<string, string>,
    dx: '確診當天白血球',
    now: '最近一次',
    source: '健保存摺檢驗檢查結果',
  },
  en: {
    title: 'From diagnosis to today',
    hint: 'Over a year and 76 blood draws. Grey bands are the three long hospital stays; tinted bands are adult normal ranges. Both lines use a log scale.',
    names: { wbc: 'White cells', plt: 'Platelets' },
    stay: 'In hospital',
    d0: 'Transplant',
    clear: 'Leukaemia gene undetectable',
    molTitle: 'Leukaemia gene and donor match',
    test: { 'BCR-ABL1': 'BCR-ABL1 leukaemia gene', STR: 'STR donor match' } as Record<string, string>,
    result: { detected: 'Detected', 'not-detected': 'Not detected', donor: 'Matches donor' } as Record<string, string>,
    dx: 'White cells at diagnosis',
    now: 'Latest',
    source: 'NHI health passbook lab results',
  },
} as const;

const fmtLog = (v: number) => (v >= 1000 ? `${v / 1000}k` : String(v));

export default function LongTermChart({ lang, extra = [] }: { lang: 'zh-TW' | 'en'; extra?: Extra[] }) {
  // 使用者在移植第 20 天之後新增的紀錄，接在健保存摺資料後面一起畫；同一天以使用者的為準。
  const DATA = useMemo(() => {
    const add = extra.filter((p): p is Extra & { date: string } => !!p.date).map((p) => ({ date: p.date, wbc: p.wbc, hb: p.hb, plt: p.plt, t: ts(p.date), mine: true }));
    const days = new Set(add.map((p) => p.date));
    return [...SEED_DATA.filter((p) => !days.has(p.date)), ...add].sort((a, b) => a.t - b.t);
  }, [extra]);
  const t = T[lang];
  const c = useThemeColors();
  const reduce = useReducedMotion();
  const first = DATA[0]!;
  const last = [...DATA].reverse().find((p) => p.wbc != null) ?? DATA[DATA.length - 1]!;
  const end = DATA[DATA.length - 1]!.t;
  const ticks: number[] = [];
  for (let d = new Date(first.t); d.getTime() <= end; d.setUTCMonth(d.getUTCMonth() + 3)) ticks.push(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const fmtDate = (v: number) => {
    const d = new Date(v);
    return lang === 'en' ? d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }) : `${d.getUTCFullYear() - 2000}/${d.getUTCMonth() + 1}`;
  };
  const colors = { wbc: c['--wl-sunrise'], plt: c['--wl-sky'] };

  return (
    <Card aria-label={t.title} id="labs-longterm">
      <SectionTitle icon={<CalendarRange size={18} />} hint={t.hint}>
        {t.title}
      </SectionTitle>
      <div className={`${s.stats} ${s.ltStats}`}>
        <div className={s.stat}>
          <span className={`${s.statNum} ${s.alert}`}>{first.wbc!.toLocaleString()}</span>
          <span className={s.statLabel}>{t.dx}</span>
          <span className={s.statSub}>{first.date} · /µL</span>
        </div>
        <div className={s.stat}>
          <span className={`${s.statNum} ${s.leaf}`}>{(last.wbc ?? 0).toLocaleString()}</span>
          <span className={s.statLabel}>{t.now}</span>
          <span className={s.statSub}>{last.date} · /µL</span>
        </div>
        <div className={s.stat}>
          <span className={`${s.statNum} ${s.leaf}`}>{FIRST_CLEAR?.date.slice(0, 7)}</span>
          <span className={s.statLabel}>{t.clear}</span>
          <span className={s.statSub}>BCR-ABL1</span>
        </div>
      </div>
      <div
        className={s.chart}
        role="img"
        aria-label={`${t.names.wbc}: ${DATA.filter((_, i) => i % 6 === 0).map((p) => `${p.date} ${(p.wbc ?? 0).toLocaleString()}`).join('，')}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={DATA} margin={{ top: 24, right: 12, bottom: 4, left: -8 }}>
            <CartesianGrid stroke={c['--wl-border']} strokeDasharray="3 6" vertical={false} />
            <ReferenceArea yAxisId="log" y1={RANGE.wbc.low} y2={RANGE.wbc.high} fill={colors.wbc} fillOpacity={0.12} stroke={colors.wbc} strokeOpacity={0.35} strokeDasharray="4 4" />
            <ReferenceArea yAxisId="log" y1={RANGE.plt.low} y2={RANGE.plt.high} fill={colors.plt} fillOpacity={0.12} stroke={colors.plt} strokeOpacity={0.35} strokeDasharray="4 4" />
            {STAYS.map((x) => (
              <ReferenceArea key={x.from} yAxisId="log" x1={ts(x.from)} x2={ts(x.to)} fill={c['--wl-text-muted']} fillOpacity={0.1} />
            ))}
            <ReferenceLine yAxisId="log" x={D0} stroke={c['--wl-gold']} strokeWidth={2} label={{ value: t.d0, position: 'insideTopLeft', fill: c['--wl-text-muted'], fontSize: 11 }} />
            {FIRST_CLEAR && (
              <ReferenceLine yAxisId="log" x={ts(FIRST_CLEAR.date)} stroke={c['--wl-leaf']} strokeDasharray="4 4" />
            )}
            <XAxis dataKey="t" type="number" scale="time" domain={[first.t, end]} ticks={ticks} tickFormatter={fmtDate} tick={{ fill: c['--wl-text-muted'], fontSize: 11 }} stroke={c['--wl-border']} />
            <YAxis yAxisId="log" scale="log" domain={[10, 400000]} ticks={[10, 100, 1000, 10000, 100000]} tickFormatter={fmtLog} allowDataOverflow tick={{ fill: c['--wl-text-muted'], fontSize: 11 }} stroke={c['--wl-border']} width={42} />
            <Tooltip
              contentStyle={{ background: c['--wl-bg-elevated'], border: `1px solid ${c['--wl-border']}`, borderRadius: 12, color: c['--wl-text'] }}
              labelFormatter={(v) => new Date(Number(v)).toISOString().slice(0, 10)}
              formatter={(v, name) => [`${Number(v).toLocaleString()} /µL`, t.names[name as 'wbc' | 'plt']]}
            />
            <Line yAxisId="log" type="monotone" dataKey="plt" name="plt" stroke={colors.plt} strokeWidth={2} dot={false} connectNulls animationDuration={reduce ? 0 : 1800} />
            <Line yAxisId="log" type="monotone" dataKey="wbc" name="wbc" stroke={colors.wbc} strokeWidth={2.5} dot={{ r: 2, fill: colors.wbc }} activeDot={{ r: 6 }} connectNulls animationDuration={reduce ? 0 : 1800} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className={s.legendTx}>
        <span className={s.swatch} style={{ ['--series' as string]: colors.wbc }} aria-hidden /> {t.names.wbc}
        <span className={s.swatch} style={{ ['--series' as string]: colors.plt }} aria-hidden /> {t.names.plt}
        <span className={s.stayBox} aria-hidden /> {t.stay}
        <SourceTag>{t.source}</SourceTag>
      </p>

      <h3 className={s.molTitle}>
        <Dna size={16} aria-hidden /> {t.molTitle}
      </h3>
      <ol className={s.molList}>
        {seed.labHistory.molecular.map((m) => (
          <li key={`${m.date}${m.test}`} data-result={m.result}>
            <time>{m.date}</time>
            <span>{t.test[m.test] ?? m.test}</span>
            <strong>{t.result[m.result] ?? m.result}</strong>
          </li>
        ))}
      </ol>
    </Card>
  );
}
