import { pickArray, seed } from '../shared/api';

export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export interface Meal {
  id: string;
  slot: Slot;
  time: string;
  zh: string;
  en: string;
  protein: boolean;
}

const PROTEIN = /蛋|魚|肉|雞|豆|奶|egg|fish|chicken|pork|beef|tofu|soy|milk|meat/i;

/** 離線示範用的一日菜單：只用煮熟、清淡的食物，避開種子資料的禁忌清單；少量多餐。 */
export const LOCAL_PLAN: Meal[] = [
  { id: 'b', slot: 'breakfast', time: '08:00', zh: '白粥、全熟蒸蛋、燙青菜', en: 'Rice congee, fully cooked steamed egg, blanched greens', protein: true },
  { id: 's1', slot: 'snack', time: '10:30', zh: '香蕉、蘇打餅乾', en: 'Banana and plain crackers', protein: false },
  { id: 'l', slot: 'lunch', time: '12:30', zh: '軟飯、清蒸魚（全熟）、炒青菜、豆腐湯', en: 'Soft rice, fully steamed fish, stir-fried greens, tofu soup', protein: true },
  { id: 's2', slot: 'snack', time: '15:30', zh: '溫豆漿', en: 'Warm soy milk', protein: true },
  { id: 'd', slot: 'dinner', time: '18:30', zh: '雞肉麵線（雞肉煮熟）、燙地瓜葉', en: 'Chicken noodle soup (chicken cooked through), blanched sweet-potato leaves', protein: true },
];

const DEFAULT_TIME: Record<Slot, string> = { breakfast: '08:00', lunch: '12:30', dinner: '18:30', snack: '15:30' };

export function normalizePlan(json: unknown): Meal[] | null {
  let src: unknown = json;
  if (json && typeof json === 'object' && !Array.isArray(json) && 'plan' in json) {
    const p = (json as { plan: unknown }).plan;
    if (p && typeof p === 'object') src = p;
  }
  const arr = pickArray(src, 'meals', 'items', 'menu');
  if (!arr || !arr.length) return null;
  const out: Meal[] = [];
  arr.forEach((raw, i) => {
    const r = raw as Record<string, unknown>;
    const slotRaw = String(r.slot ?? 'snack');
    const slot = (['breakfast', 'lunch', 'dinner', 'snack'].includes(slotRaw) ? slotRaw : 'snack') as Slot;
    const text = (v: unknown, k: 'zh' | 'en') =>
      Array.isArray(v)
        ? v.map((x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? String((x as Record<string, unknown>)[k] ?? '') : '')).filter(Boolean).join(k === 'zh' ? '、' : ', ')
        : typeof v === 'string'
          ? v
          : '';
    const zh = text(r.planZh ?? r.zh ?? r.plan ?? r.title ?? r.items ?? r.name, 'zh');
    const en = text(r.planEn ?? r.en ?? r.items, 'en') || zh;
    if (!zh) return;
    out.push({ id: String(r.id ?? `${slot}-${i}`), slot, time: typeof r.time === 'string' ? r.time : DEFAULT_TIME[slot], zh, en, protein: typeof r.protein === 'boolean' ? r.protein : PROTEIN.test(`${zh} ${en}`) });
  });
  return out.length ? out.sort((a, b) => a.time.localeCompare(b.time)) : null;
}

export interface ServerExtras {
  reminders: { time: string; zh: string; en: string }[] | null;
  hydrationZh: string | null;
  hydrationEn: string | null;
}

/** 伺服器菜單（buildNutritionPlan）額外帶的住院提醒與喝水說明。 */
export function planExtras(json: unknown): ServerExtras {
  const r = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
  const rem = Array.isArray(r.inpatientReminders)
    ? (r.inpatientReminders as Record<string, unknown>[]).filter((x) => typeof x.time === 'string' && typeof x.zh === 'string').map((x) => ({ time: String(x.time), zh: String(x.zh), en: String(x.en ?? x.zh) }))
    : null;
  const h = (r.hydration && typeof r.hydration === 'object' ? r.hydration : {}) as Record<string, unknown>;
  return { reminders: rem && rem.length ? rem : null, hydrationZh: typeof h.noteZh === 'string' ? h.noteZh : null, hydrationEn: typeof h.noteEn === 'string' ? h.noteEn : null };
}

export const AVOID = seed.nutrition.avoid;
export const PRINCIPLES = seed.nutrition.principles;
export const CONFLICT = seed.nutrition.conflictNote;
