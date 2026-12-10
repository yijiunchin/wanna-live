import { seed } from '@wannalive/care';
import type { Preferences } from './preferences';
import { mealTimesFor } from './schedule';
import { hhmmToMin, minToHhmm } from './time';

/**
 * 規則式一日菜單。不是醫療建議：只把醫院衛教單的禁忌、飲食原則與使用者偏好放在一起排。
 * 食物清單是常見的台灣家常菜，標籤用來套用規則。
 */

export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type FoodTag =
  | 'cooked' // 完全煮熟
  | 'raw' // 生食或可能未全熟
  | 'protein' // 蛋白質主角
  | 'vegetarian'
  | 'soft' // 好入口、噁心時也吃得下
  | 'hydrating' // 湯品、含水分高
  | 'grapefruit' // 葡萄柚、柚子
  | 'alcohol' // 料理加酒（麻油雞、燒酒雞）
  | 'herbal' // 中藥材燉補
  | 'peelable'; // 厚皮水果，洗淨去皮後食用

export interface Food {
  id: string;
  zh: string;
  en: string;
  slots: Slot[];
  tags: FoodTag[];
}

export const FOODS: Food[] = [
  // 早餐
  { id: 'congee-fish', zh: '鮮魚粥', en: 'Fish congee', slots: ['breakfast', 'dinner'], tags: ['cooked', 'protein', 'soft', 'hydrating'] },
  { id: 'congee-veg', zh: '地瓜稀飯配肉鬆', en: 'Sweet potato congee with pork floss', slots: ['breakfast'], tags: ['cooked', 'soft', 'hydrating'] },
  { id: 'steamed-egg', zh: '蒸蛋（全熟）', en: 'Steamed egg (fully set)', slots: ['breakfast', 'dinner'], tags: ['cooked', 'protein', 'soft', 'vegetarian'] },
  { id: 'soy-milk', zh: '熱豆漿配饅頭', en: 'Hot soy milk with steamed bun', slots: ['breakfast'], tags: ['cooked', 'protein', 'vegetarian', 'hydrating'] },
  { id: 'egg-pancake', zh: '蛋餅（蛋煎全熟）', en: 'Egg crepe (egg fully cooked)', slots: ['breakfast'], tags: ['cooked', 'protein', 'vegetarian'] },
  { id: 'oatmeal', zh: '燕麥牛奶粥', en: 'Oatmeal cooked in milk', slots: ['breakfast', 'snack'], tags: ['cooked', 'soft', 'vegetarian', 'hydrating'] },
  { id: 'half-boiled-egg', zh: '半熟荷包蛋', en: 'Runny fried egg', slots: ['breakfast'], tags: ['raw', 'protein', 'vegetarian'] },
  // 午晚餐
  { id: 'chicken-rice', zh: '雞肉飯（雞胸肉）', en: 'Chicken rice', slots: ['lunch', 'dinner'], tags: ['cooked', 'protein'] },
  { id: 'steamed-fish', zh: '清蒸鱸魚配白飯', en: 'Steamed sea bass with rice', slots: ['lunch', 'dinner'], tags: ['cooked', 'protein', 'soft'] },
  { id: 'tofu-veg', zh: '家常豆腐燴青菜', en: 'Braised tofu with greens', slots: ['lunch', 'dinner'], tags: ['cooked', 'protein', 'vegetarian', 'soft'] },
  { id: 'beef-noodle', zh: '清燉牛肉麵', en: 'Clear beef noodle soup', slots: ['lunch', 'dinner'], tags: ['cooked', 'protein', 'hydrating'] },
  { id: 'veg-noodle', zh: '蔬菜湯麵', en: 'Vegetable noodle soup', slots: ['lunch', 'dinner'], tags: ['cooked', 'vegetarian', 'soft', 'hydrating'] },
  { id: 'pork-rib-soup', zh: '蘿蔔排骨湯配飯', en: 'Pork rib and radish soup with rice', slots: ['lunch', 'dinner'], tags: ['cooked', 'protein', 'hydrating'] },
  { id: 'egg-fried-rice', zh: '蛋炒飯配燙青菜', en: 'Egg fried rice with blanched greens', slots: ['lunch'], tags: ['cooked', 'protein', 'vegetarian'] },
  { id: 'sashimi', zh: '生魚片丼', en: 'Sashimi rice bowl', slots: ['lunch', 'dinner'], tags: ['raw', 'protein'] },
  { id: 'salad', zh: '生菜沙拉', en: 'Raw garden salad', slots: ['lunch', 'dinner'], tags: ['raw', 'vegetarian'] },
  { id: 'sesame-chicken', zh: '麻油雞', en: 'Sesame-oil chicken (cooked with rice wine)', slots: ['dinner'], tags: ['cooked', 'protein', 'alcohol'] },
  { id: 'herbal-ribs', zh: '藥燉排骨', en: 'Herbal braised pork ribs', slots: ['dinner'], tags: ['cooked', 'protein', 'herbal'] },
  // 點心
  { id: 'banana', zh: '香蕉', en: 'Banana', slots: ['snack'], tags: ['peelable', 'vegetarian', 'soft'] },
  { id: 'papaya', zh: '木瓜（去皮切塊）', en: 'Papaya, peeled', slots: ['snack'], tags: ['peelable', 'vegetarian', 'soft'] },
  { id: 'pomelo', zh: '柚子', en: 'Pomelo', slots: ['snack'], tags: ['grapefruit', 'peelable', 'vegetarian'] },
  { id: 'grapefruit-juice', zh: '葡萄柚汁', en: 'Grapefruit juice', slots: ['snack'], tags: ['grapefruit', 'vegetarian', 'hydrating'] },
  { id: 'pudding', zh: '雞蛋布丁（市售密封）', en: 'Sealed egg pudding', slots: ['snack'], tags: ['cooked', 'protein', 'soft', 'vegetarian'] },
  { id: 'red-bean-soup', zh: '紅豆湯', en: 'Sweet red bean soup', slots: ['snack'], tags: ['cooked', 'vegetarian', 'hydrating', 'soft'] },
  { id: 'soda-cracker', zh: '蘇打餅乾', en: 'Soda crackers', slots: ['snack'], tags: ['cooked', 'vegetarian'] },
  { id: 'warm-milk', zh: '溫鮮奶（保久乳）', en: 'Warm UHT milk', slots: ['snack'], tags: ['cooked', 'protein', 'vegetarian', 'hydrating'] },
  { id: 'tea-egg', zh: '茶葉蛋', en: 'Tea egg', slots: ['snack'], tags: ['cooked', 'protein', 'vegetarian'] },
  { id: 'bubble-tea', zh: '手搖珍珠奶茶', en: 'Bubble tea from a stall', slots: ['snack'], tags: ['raw', 'vegetarian'] },
];

/** 種子禁忌 id → 被排除的標籤。 */
const AVOID_TAG: Record<string, FoodTag> = { grapefruit: 'grapefruit', raw: 'raw', alcohol: 'alcohol', herbal: 'herbal' };

export type Phase = 'diagnosis' | 'induction' | 'consolidation' | 'transplant' | 'engraftment' | 'discharge' | 'maintenance' | string;

/** 白血球可能很低、要低菌飲食的階段。 */
export const NEUTROPENIC_PHASES = ['induction', 'consolidation', 'transplant', 'engraftment'];
/** 恢復期：加強蛋白質。 */
export const RECOVERY_PHASES = ['engraftment', 'discharge', 'maintenance'];

export interface PlanItem {
  id: string;
  zh: string;
  en: string;
  reasonZh: string;
  reasonEn: string;
}

export interface PlanMeal {
  slot: Slot;
  time: string;
  items: PlanItem[];
}

export interface NutritionPlan {
  date: string;
  phase: Phase;
  inpatient: boolean;
  rules: { id: string; zh: string; en: string }[];
  meals: PlanMeal[];
  excluded: { id: string; zh: string; reasonZh: string; reasonEn: string }[];
  hydration: { targetMl: number | null; noteZh: string; noteEn: string; reminders: string[] };
  inpatientReminders: { time: string; zh: string; en: string }[];
  principles: { zh: string; en: string }[];
  disclaimer: { zh: string; en: string };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function matchesAny(food: Food, words: string[] | undefined): boolean {
  if (!words || words.length === 0) return false;
  return words.some((w) => {
    const x = w.trim().toLowerCase();
    return x.length > 0 && (food.zh.toLowerCase().includes(x) || food.en.toLowerCase().includes(x) || food.id === x);
  });
}

export interface PlanInput {
  date: string;
  phase: Phase;
  prefs: Preferences;
  /** 種子禁忌 id，預設取 xiaolu.json nutrition.avoid */
  avoidIds?: string[];
}

export function buildNutritionPlan(input: PlanInput): NutritionPlan {
  const { date, phase, prefs } = input;
  const avoidIds = input.avoidIds ?? seed.nutrition.avoid.map((a) => a.id);
  const neutropenic = NEUTROPENIC_PHASES.includes(phase);
  const recovery = RECOVERY_PHASES.includes(phase);
  const inpatient = prefs.inpatient === true;
  const vegetarian = prefs.diet?.vegetarian === true;
  const rules: NutritionPlan['rules'] = [];
  const excluded: NutritionPlan['excluded'] = [];

  const blocked = new Set<FoodTag>();
  for (const id of avoidIds) {
    const tag = AVOID_TAG[id];
    if (tag) blocked.add(tag);
  }
  if (neutropenic) {
    rules.push({ id: 'low-microbial', zh: '低菌飲食：只選完全煮熟、現做現吃的食物；水果選厚皮、洗淨去皮', en: 'Low-microbial diet: fully cooked, freshly made food; thick-skinned fruit, washed and peeled' });
    rules.push({ id: 'small-frequent', zh: '少量多餐：一天加到三次點心', en: 'Small, frequent meals: up to three snacks a day' });
  } else {
    rules.push({ id: 'small-frequent', zh: '少量多餐、清淡飲食', en: 'Small, frequent, light meals' });
  }
  if (recovery) rules.push({ id: 'protein', zh: '恢復期加強蛋白質：每餐都有一樣蛋白質主角', en: 'Recovery: a protein source at every meal' });
  if (vegetarian) rules.push({ id: 'vegetarian', zh: '依偏好只排蛋奶素', en: 'Vegetarian (lacto-ovo) by preference' });

  const avoidById = new Map(seed.nutrition.avoid.map((a) => [a.id, a]));
  const reasonFor = (f: Food): { zh: string; en: string } | null => {
    for (const [id, tag] of Object.entries(AVOID_TAG)) {
      if (f.tags.includes(tag) && blocked.has(tag)) {
        const a = avoidById.get(id);
        return { zh: `衛教單禁忌：${a?.zh ?? id}（${a?.reasonZh ?? ''}）`, en: `Leaflet says avoid: ${a?.en ?? id} (${a?.reasonEn ?? ''})` };
      }
    }
    if (neutropenic && !f.tags.includes('cooked') && !f.tags.includes('peelable')) return { zh: '低菌飲食期間不吃未煮熟的食物', en: 'Not fully cooked; skip during low-microbial phase' };
    if (vegetarian && !f.tags.includes('vegetarian')) return { zh: '不符合素食偏好', en: 'Not vegetarian' };
    if (matchesAny(f, prefs.diet?.dislikes)) return { zh: '你說不喜歡', en: 'You said you dislike it' };
    return null;
  };

  const allowed: Food[] = [];
  for (const f of FOODS) {
    const r = reasonFor(f);
    if (r) excluded.push({ id: f.id, zh: f.zh, reasonZh: r.zh, reasonEn: r.en });
    else allowed.push(f);
  }

  const mt = mealTimesFor(prefs);
  const seedN = hashStr(`${date}|${phase}`);
  const used = new Set<string>();

  const pick = (slot: Slot, salt: number, needProtein: boolean): Food | undefined => {
    let cands = allowed.filter((f) => f.slots.includes(slot) && !used.has(f.id));
    if (needProtein) {
      const p = cands.filter((f) => f.tags.includes('protein'));
      if (p.length > 0) cands = p;
    }
    const liked = cands.filter((f) => matchesAny(f, prefs.diet?.likes));
    const pool = liked.length > 0 ? liked : cands;
    if (pool.length === 0) return undefined;
    const f = pool[(seedN + salt * 7919) % pool.length]!;
    used.add(f.id);
    return f;
  };

  const explain = (f: Food, slot: Slot): PlanItem => {
    const zh: string[] = [];
    const en: string[] = [];
    if (matchesAny(f, prefs.diet?.likes)) {
      zh.push('你喜歡');
      en.push('you like it');
    }
    if (neutropenic && f.tags.includes('cooked')) {
      zh.push('完全煮熟，符合低菌飲食');
      en.push('fully cooked, fits low-microbial diet');
    }
    if (neutropenic && f.tags.includes('peelable')) {
      zh.push('厚皮水果，洗淨去皮再吃');
      en.push('thick-skinned fruit; wash and peel');
    }
    if (recovery && f.tags.includes('protein')) {
      zh.push('補充蛋白質，幫助恢復');
      en.push('protein for recovery');
    }
    if (f.tags.includes('soft')) {
      zh.push('好入口，沒胃口時也容易吃');
      en.push('easy to eat when appetite is low');
    }
    if (f.tags.includes('hydrating')) {
      zh.push('含水分，順便補水');
      en.push('adds fluids');
    }
    if (zh.length === 0) {
      zh.push(slot === 'snack' ? '兩餐之間補充熱量' : '清淡家常');
      en.push(slot === 'snack' ? 'energy between meals' : 'light home cooking');
    }
    return { id: f.id, zh: f.zh, en: f.en, reasonZh: zh.join('；'), reasonEn: en.join('; ') };
  };

  const meals: PlanMeal[] = [];
  let salt = 0;
  for (const slot of ['breakfast', 'lunch', 'dinner'] as const) {
    const items: PlanItem[] = [];
    const main = pick(slot, salt++, recovery);
    if (main) items.push(explain(main, slot));
    meals.push({ slot, time: mt[slot], items });
  }
  const snackCount = neutropenic || inpatient ? 3 : 2;
  const bTime = hhmmToMin(mt.breakfast);
  const lTime = hhmmToMin(mt.lunch);
  const dTime = hhmmToMin(mt.dinner);
  const snackTimes = [minToHhmm((bTime + lTime) / 2), mt.snack, minToHhmm(dTime + 150)];
  for (let i = 0; i < snackCount; i++) {
    const f = pick('snack', salt++, recovery && i === 0);
    if (f) meals.push({ slot: 'snack', time: snackTimes[i]!, items: [explain(f, 'snack')] });
  }
  meals.sort((a, b) => a.time.localeCompare(b.time));

  // 補水：每 2 小時提醒一次，從起床到晚餐後。
  const hydrationReminders: string[] = [];
  for (let t = bTime; t <= dTime + 120; t += 120) hydrationReminders.push(minToHhmm(t));
  const target = prefs.hydrationTargetMl ?? null;
  const hydration = {
    targetMl: target,
    noteZh: target ? `今天目標 ${target} 毫升（醫療團隊設定），每天量體重，留意水腫。` : '多喝水；每日飲水量請依醫療團隊建議，可在偏好設定填入。每天量體重，留意水腫。',
    noteEn: target ? `Target ${target} ml today (set by your care team). Weigh yourself daily to catch fluid build-up.` : 'Drink plenty; follow your care team on the daily amount (you can enter it in preferences). Weigh yourself daily.',
    reminders: hydrationReminders,
  };

  const inpatientReminders: NutritionPlan['inpatientReminders'] = [];
  if (inpatient) {
    inpatientReminders.push(
      { time: mt.breakfast, zh: '住院餐送到後趁熱吃；吃不完的不要留到下一餐', en: 'Eat hospital meals while hot; do not save leftovers for later' },
      { time: minToHhmm(lTime - 60), zh: '家屬送餐：要完全煮熟、當餐吃完，不帶隔夜菜和生菜', en: 'Family-brought food: fully cooked, eaten at once; no leftovers or raw salad' },
      { time: mt.lunch, zh: '記錄這餐吃了幾成（eaten_pct），讓護理師和營養師看得到', en: 'Log how much of this meal was eaten (eaten_pct) for nurses and dietitians' },
      { time: mt.snack, zh: '點心時間：噁心時改吃蘇打餅乾或布丁，少量多次', en: 'Snack time: crackers or pudding if nauseous, small and often' },
      { time: mt.dinner, zh: '晚餐後量體重或記錄進出量（依病房規定）', en: 'After dinner: weigh or record intake/output if your ward asks' },
    );
    if (neutropenic) inpatientReminders.push({ time: minToHhmm(bTime - 30), zh: '飯前洗手；餐具與水杯每天清洗', en: 'Wash hands before eating; clean cups and utensils daily' });
    inpatientReminders.sort((a, b) => a.time.localeCompare(b.time));
  }

  return {
    date,
    phase,
    inpatient,
    rules,
    meals,
    excluded,
    hydration,
    inpatientReminders,
    principles: seed.nutrition.principles,
    disclaimer: {
      zh: '這是依衛教單禁忌與你的偏好排出的參考菜單，不是醫療建議；有疑問請問醫師或營養師。',
      en: 'A reference menu built from leaflet restrictions and your preferences. Not medical advice; ask your doctor or dietitian.',
    },
  };
}

/** 依日期找出當下所處階段：取該日（含）以前最新一筆非 event 的病程。 */
export function phaseOn(date: string, timeline: { date: string; phase: string }[]): Phase {
  const sorted = timeline.filter((t) => t.phase !== 'event' && t.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  return sorted.at(-1)?.phase ?? 'maintenance';
}
