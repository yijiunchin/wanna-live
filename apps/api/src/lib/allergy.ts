import { diffDays } from './time';

export interface SymptomRow {
  id: string;
  loggedAt: string; // ISO
  kind: string;
  severity: number | null;
  note: string | null;
}

export interface AllergySummary {
  generatedAt: string;
  episodes: { date: string; kind: string; severity: number | null; note: string | null; precededBy: { date: string; trigger: string; daysBefore: number } | null }[];
  triggers: { date: string; trigger: string }[];
  patterns: { trigger: string; occurrences: number; lagDays: number; dates: string[]; zh: string; en: string }[];
  zh: string;
  en: string;
  disclaimer: { zh: string; en: string };
}

/** 觸發物紀錄的 kind：注射或用藥事件。 */
export const TRIGGER_KINDS = ['trigger', 'injection'];
/** 視為過敏反應的 kind。 */
export const REACTION_KINDS = ['allergy', 'rash', 'hives', 'diarrhea'];

const MAX_LAG_DAYS = 2;

function dateOf(iso: string): string {
  // 以台北日期判斷「隔天」
  return new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** 給醫師看的一頁摘要：找出「某觸發物後 N 天出現反應」且發生兩次以上的規律。 */
export function buildAllergySummary(rows: SymptomRow[], now = new Date()): AllergySummary {
  const sorted = [...rows].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  const triggers = sorted.filter((r) => TRIGGER_KINDS.includes(r.kind)).map((r) => ({ date: dateOf(r.loggedAt), trigger: (r.note ?? '未註明').trim() }));
  const episodes = sorted
    .filter((r) => REACTION_KINDS.includes(r.kind))
    .map((r) => {
      const d = dateOf(r.loggedAt);
      const prior = triggers
        .map((t) => ({ ...t, daysBefore: diffDays(d, t.date) }))
        .filter((t) => t.daysBefore >= 0 && t.daysBefore <= MAX_LAG_DAYS)
        .sort((a, b) => a.daysBefore - b.daysBefore)[0];
      return { date: d, kind: r.kind, severity: r.severity, note: r.note, precededBy: prior ?? null };
    });

  const groups = new Map<string, { lag: number; dates: string[] }[]>();
  for (const e of episodes) {
    if (!e.precededBy) continue;
    const list = groups.get(e.precededBy.trigger) ?? [];
    list.push({ lag: e.precededBy.daysBefore, dates: [e.date] });
    groups.set(e.precededBy.trigger, list);
  }
  const patterns: AllergySummary['patterns'] = [];
  for (const [trigger, list] of groups) {
    if (list.length < 2) continue;
    const lags = list.map((l) => l.lag);
    const lag = lags.sort((a, b) => a - b)[Math.floor(lags.length / 2)]!;
    const dates = list.flatMap((l) => l.dates);
    const lagZh = lag === 0 ? '當天' : lag === 1 ? '隔天' : `${lag} 天後`;
    const lagEn = lag === 0 ? 'the same day' : lag === 1 ? 'the day after' : `${lag} days after`;
    patterns.push({
      trigger,
      occurrences: list.length,
      lagDays: lag,
      dates,
      zh: `${list.length} 次反應都發生在使用 ${trigger} 的${lagZh}（${dates.join('、')}）。`,
      en: `All ${list.length} reactions happened ${lagEn} ${trigger} (${dates.join(', ')}).`,
    });
  }

  const zhLines = [
    '過敏與症狀摘要（病人自行記錄，給醫師參考）',
    `反應紀錄 ${episodes.length} 筆；可疑觸發紀錄 ${triggers.length} 筆。`,
    ...patterns.map((p) => `規律：${p.zh}`),
    ...episodes.map((e) => `・${e.date} ${e.note ?? e.kind}${e.precededBy ? `（前 ${e.precededBy.daysBefore} 天：${e.precededBy.trigger}）` : ''}`),
    patterns.length > 0 ? '請醫師評估是否需要把這個藥物記到過敏欄位。' : '',
  ].filter(Boolean);
  const enLines = [
    'Allergy and symptom summary (patient-recorded, for the doctor)',
    `${episodes.length} reaction entries; ${triggers.length} possible-trigger entries.`,
    ...patterns.map((p) => `Pattern: ${p.en}`),
    ...episodes.map((e) => `- ${e.date} ${e.note ?? e.kind}${e.precededBy ? ` (${e.precededBy.daysBefore} day(s) after ${e.precededBy.trigger})` : ''}`),
    patterns.length > 0 ? 'Please consider whether this drug belongs in the allergy field.' : '',
  ].filter(Boolean);

  return {
    generatedAt: now.toISOString(),
    episodes,
    triggers,
    patterns,
    zh: zhLines.join('\n'),
    en: enLines.join('\n'),
    disclaimer: { zh: '本摘要由病人紀錄整理，僅供參考，判讀以醫師為準。', en: 'Compiled from patient records for reference; clinical judgement rests with the doctor.' },
  };
}
