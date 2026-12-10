import type { Preferences } from './preferences';
import { addDays, diffDays, hhmmToMin, isHhmm, minToHhmm } from './time';

/** 預設起床時間；預設服藥／餐點時間都以此為基準。 */
export const DEFAULT_WAKE = '07:00';

export const DOSE_TIMES: Record<string, string[]> = {
  QD: ['09:00'],
  BID: ['09:00', '21:00'],
  Q12H: ['09:00', '21:00'],
  TID: ['08:00', '13:00', '19:00'],
  QID: ['08:00', '12:00', '17:00', '21:00'],
};

export const HOME_MEAL_TIMES = { breakfast: '07:30', lunch: '12:00', snack: '15:00', dinner: '18:00' } as const;
export const INPATIENT_MEAL_TIMES = { breakfast: '07:00', lunch: '11:30', snack: '14:30', dinner: '17:00' } as const;

export interface MedLike {
  id: string;
  name: string;
  generic?: string | null;
  dose?: string | null;
  frequency: string;
  timesJson?: string | null;
  startDate?: string | null;
  days?: number | null;
  notes?: string | null;
}

export interface AppointmentLike {
  id: string;
  date: string;
  time?: string;
  dept?: string;
  note?: string;
  fasting?: boolean;
}

export interface ScheduleItem {
  time: string; // HH:MM 台北時間
  kind: 'med' | 'meal' | 'appointment';
  id: string;
  title: string;
  detail?: string;
  medicationId?: string;
  slot?: 'breakfast' | 'lunch' | 'snack' | 'dinner';
}

export function isPrn(freq: string): boolean {
  return /\bPRN\b/i.test(freq);
}

/** 頻率 → 預設時間（未平移）。PRN 回傳空陣列。 */
export function baseDoseTimes(freq: string): string[] {
  if (isPrn(freq)) return [];
  const key = freq.trim().toUpperCase().replace(/\s+/g, '');
  return [...(DOSE_TIMES[key] ?? [])];
}

/** 起床時間平移量（分鐘）。 */
export function wakeShift(prefs: Preferences): number {
  return isHhmm(prefs.wakeTime) ? hhmmToMin(prefs.wakeTime) - hhmmToMin(DEFAULT_WAKE) : 0;
}

/** 某藥在某天的服藥時間（已套用偏好）。times_json 若有自訂時間則優先，且不平移。 */
export function doseTimesFor(med: MedLike, prefs: Preferences): string[] {
  if (med.timesJson) {
    try {
      const custom = JSON.parse(med.timesJson);
      if (Array.isArray(custom) && custom.length > 0 && custom.every(isHhmm)) return [...custom].sort();
    } catch {
      /* 落到預設 */
    }
  }
  const shift = wakeShift(prefs);
  return baseDoseTimes(med.frequency).map((t) => minToHhmm(hhmmToMin(t) + shift)).sort();
}

export function isActiveOn(med: MedLike, date: string): boolean {
  if (!med.startDate) return true;
  if (diffDays(date, med.startDate) < 0) return false;
  if (med.days && med.days > 0 && diffDays(date, addDays(med.startDate, med.days)) >= 0) return false;
  return true;
}

export function mealTimesFor(prefs: Preferences): Record<'breakfast' | 'lunch' | 'snack' | 'dinner', string> {
  if (prefs.inpatient) return { ...INPATIENT_MEAL_TIMES };
  const shift = wakeShift(prefs);
  const out = {} as Record<'breakfast' | 'lunch' | 'snack' | 'dinner', string>;
  for (const k of ['breakfast', 'lunch', 'snack', 'dinner'] as const) {
    const custom = prefs.mealTimes?.[k];
    out[k] = custom && isHhmm(custom) ? custom : minToHhmm(hhmmToMin(HOME_MEAL_TIMES[k]) + shift);
  }
  return out;
}

const SLOT_ZH = { breakfast: '早餐', lunch: '午餐', snack: '點心', dinner: '晚餐' } as const;

export interface DaySchedule {
  date: string;
  items: ScheduleItem[];
  prn: { medicationId: string; title: string; detail?: string }[];
}

/** 把用藥展開成當日時間點，與餐點、回診合併後依時間排序。 */
export function buildSchedule(
  date: string,
  meds: MedLike[],
  appointments: AppointmentLike[],
  prefs: Preferences,
  include: { meds: boolean; meals: boolean; appointments: boolean } = { meds: true, meals: true, appointments: true },
): DaySchedule {
  const items: ScheduleItem[] = [];
  const prn: DaySchedule['prn'] = [];
  if (include.meds) {
    for (const m of meds) {
      if (!isActiveOn(m, date)) continue;
      const title = `${m.name}${m.dose ? ` ${m.dose}` : ''}`;
      if (isPrn(m.frequency)) {
        prn.push({ medicationId: m.id, title, detail: m.notes ?? undefined });
        continue;
      }
      for (const t of doseTimesFor(m, prefs)) {
        items.push({ time: t, kind: 'med', id: `${m.id}@${date}T${t}`, medicationId: m.id, title, detail: m.notes ?? m.generic ?? undefined });
      }
    }
  }
  if (include.meals) {
    const mt = mealTimesFor(prefs);
    for (const slot of ['breakfast', 'lunch', 'snack', 'dinner'] as const) {
      items.push({ time: mt[slot], kind: 'meal', id: `meal-${slot}@${date}`, slot, title: SLOT_ZH[slot] });
    }
  }
  if (include.appointments) {
    for (const a of appointments) {
      if (a.date !== date) continue;
      items.push({
        time: a.time && isHhmm(a.time) ? a.time : '09:00',
        kind: 'appointment',
        id: a.id,
        title: a.dept ? `回診：${a.dept}` : '回診',
        detail: [a.fasting ? '需空腹' : null, a.note].filter(Boolean).join('；') || undefined,
      });
    }
  }
  const order = { appointment: 0, med: 1, meal: 2 } as const;
  items.sort((x, y) => x.time.localeCompare(y.time) || order[x.kind] - order[y.kind]);
  return { date, items, prn };
}
