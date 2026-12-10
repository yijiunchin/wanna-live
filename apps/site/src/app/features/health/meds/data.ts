import { num, pickArray, seed, type Lang } from '../shared/api';

export interface Med {
  id: string;
  name: string;
  generic: string;
  dose: string;
  frequency: string;
  times: string[];
  prn: boolean;
  route: string;
  purposeZh: string;
  purposeEn: string;
  notesZh?: string;
  notesEn?: string;
}

export interface Rule {
  id: string;
  kind: string;
  textZh: string;
  textEn: string;
  source: string;
}

export const RULES: Rule[] = seed.medicationRules;
export const MISSED_RULE = RULES.find((r) => r.kind === 'missed-dose');

/** 依頻次決定當日服藥時間。 */
export function timesFor(frequency: string): string[] {
  const f = frequency.toUpperCase();
  if (f.startsWith('PRN')) return [];
  if (f === 'QD') return ['09:00'];
  if (f === 'BID' || f === 'Q12H') return ['09:00', '21:00'];
  if (f === 'TID') return ['08:00', '13:00', '19:00'];
  if (f === 'QID') return ['08:00', '12:00', '17:00', '21:00'];
  return ['09:00'];
}

/** 用藥教育單只寫了一天一次與一天兩次的補吃時限；其他頻次回傳 null，請使用者問藥師。 */
export function missedWindowHours(frequency: string): number | null {
  const f = frequency.toUpperCase();
  if (f === 'QD') return 12;
  if (f === 'BID' || f === 'Q12H') return 6;
  return null;
}

export function freqLabel(frequency: string, lang: Lang): string {
  const f = frequency.toUpperCase();
  const zh: Record<string, string> = { QD: '一天一次', BID: '一天兩次', Q12H: '每 12 小時一次', TID: '一天三次', QID: '一天四次', 'PRN BID': '需要時才用，一天最多兩次', PRN: '需要時才用' };
  const en: Record<string, string> = { QD: 'Once a day', BID: 'Twice a day', Q12H: 'Every 12 hours', TID: 'Three times a day', QID: 'Four times a day', 'PRN BID': 'As needed, up to twice a day', PRN: 'As needed' };
  return (lang === 'zh-TW' ? zh : en)[f] ?? frequency;
}

export function routeLabel(route: string, lang: Lang): string {
  const zh: Record<string, string> = { oral: '口服', eye: '眼藥水', 'oral-dispersible': '口溶錠，放舌頭上會化開' };
  const en: Record<string, string> = { oral: 'By mouth', eye: 'Eye drops', 'oral-dispersible': 'Melts on the tongue' };
  return (lang === 'zh-TW' ? zh : en)[route] ?? route;
}

/** 找出和這個藥有關的間隔／時間規則（比對學名）。 */
export function rulesFor(med: Med): Rule[] {
  const g = med.generic.toLowerCase();
  return RULES.filter((r) => r.kind !== 'missed-dose' && r.textEn.toLowerCase().includes(g));
}

function fromSeed(): Med[] {
  return seed.medications.map((m) => ({
    id: m.id,
    name: m.name,
    generic: m.generic,
    dose: m.dose,
    frequency: m.frequency,
    times: timesFor(m.frequency),
    prn: m.frequency.toUpperCase().startsWith('PRN'),
    route: m.route,
    purposeZh: m.purposeZh,
    purposeEn: m.purposeEn,
    notesZh: 'notesZh' in m ? m.notesZh : undefined,
    notesEn: 'notesEn' in m ? m.notesEn : undefined,
  }));
}
export const SEED_MEDS = fromSeed();

/** 把 API 回應轉成 Med；欄位缺漏時用種子資料補。 */
export function normalizeMeds(json: unknown): Med[] | null {
  const arr = pickArray(json, 'medications', 'items', 'data');
  if (!arr || arr.length === 0) return null;
  const out: Med[] = [];
  for (const raw of arr) {
    const r = raw as Record<string, unknown>;
    const id = String(r.id ?? '');
    const generic = String(r.generic ?? r.name ?? '');
    if (!id || !generic) continue;
    const match = SEED_MEDS.find((m) => m.id === id || m.generic.toLowerCase() === generic.toLowerCase());
    const frequency = String(r.frequency ?? match?.frequency ?? 'QD');
    let times: string[] | null = null;
    const tj = r.times ?? r.timesJson ?? r.times_json;
    try {
      const parsed = typeof tj === 'string' ? JSON.parse(tj) : tj;
      if (Array.isArray(parsed) && parsed.every((t) => typeof t === 'string' && /^\d{2}:\d{2}$/.test(t))) times = parsed;
    } catch {
      /* 忽略 */
    }
    out.push({
      id,
      name: String(r.name ?? match?.name ?? generic),
      generic,
      dose: String(r.dose ?? match?.dose ?? ''),
      frequency,
      times: times ?? timesFor(frequency),
      prn: frequency.toUpperCase().startsWith('PRN'),
      route: String(r.route ?? match?.route ?? 'oral'),
      purposeZh: String(r.purposeZh ?? match?.purposeZh ?? r.notes ?? ''),
      purposeEn: String(r.purposeEn ?? match?.purposeEn ?? r.notes ?? ''),
      notesZh: (r.notesZh as string | undefined) ?? match?.notesZh ?? (typeof r.notes === 'string' ? r.notes : undefined),
      notesEn: (r.notesEn as string | undefined) ?? match?.notesEn,
    });
  }
  void num;
  return out.length ? out : null;
}

export interface Slot {
  key: string;
  med: Med;
  time: string;
}

export function buildSlots(meds: Med[]): Slot[] {
  const slots: Slot[] = [];
  for (const med of meds) for (const time of med.times) slots.push({ key: `${med.id}@${time}`, med, time });
  return slots.sort((a, b) => a.time.localeCompare(b.time) || a.med.name.localeCompare(b.med.name));
}

/** 服藥時間一律以台北時間計算，與後端 schedule 的 scheduledAt 對得上。 */
export function scheduledISO(date: string, time: string): string {
  return new Date(`${date}T${time}:00+08:00`).toISOString();
}

export function hoursSince(date: string, time: string, now = new Date()): number {
  const t = new Date(`${date}T${time}:00`).getTime();
  return Math.max(0, (now.getTime() - t) / 3_600_000);
}
