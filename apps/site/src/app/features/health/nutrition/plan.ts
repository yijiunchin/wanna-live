import { apiGet, loadLocal, pickArray, saveLocal, seed } from '../shared/api';

export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
/** 一道菜。使用者自己輸入的菜，中英文欄位都放原文。 */
export interface Dish {
  zh: string;
  en: string;
}
export interface Meal {
  id: string;
  slot: Slot;
  time: string;
  zh: string;
  en: string;
  protein: boolean;
  dishes: Dish[];
  /** 這一餐是使用者自己改過的菜單 */
  custom?: boolean;
}

const PROTEIN = /蛋|魚|肉|雞|豆|奶|蛋白|egg|fish|chicken|pork|beef|tofu|soy|milk|meat|protein/i;
const MAIN_SLOTS: Slot[] = ['breakfast', 'lunch', 'dinner'];

/** 小盧每餐都會搭一份高蛋白補品，建議菜單的早午晚餐預設都帶上。 */
export const SUPPLEMENT: Dish = { zh: '高蛋白補品', en: 'High-protein supplement' };

const joinZh = (d: Dish[]) => d.map((x) => x.zh).join('、');
const joinEn = (d: Dish[]) => d.map((x) => x.en).join(', ');

function makeMeal(id: string, slot: Slot, time: string, dishes: Dish[], protein?: boolean): Meal {
  return { id, slot, time, dishes, zh: joinZh(dishes), en: joinEn(dishes), protein: protein ?? PROTEIN.test(`${joinZh(dishes)} ${joinEn(dishes)}`) };
}

/** 早午晚餐補上高蛋白補品（已經有就不重複）。 */
function withSupplement(m: Meal): Meal {
  if (!MAIN_SLOTS.includes(m.slot) || m.dishes.some((d) => d.zh === SUPPLEMENT.zh)) return m;
  return makeMeal(m.id, m.slot, m.time, [...m.dishes, SUPPLEMENT], true);
}

/** 依餐別編號：breakfast-1、snack-1、snack-2…；離線菜單和伺服器菜單用同一套 id，自訂菜單才對得上。 */
function renumber(meals: Meal[]): Meal[] {
  const n: Record<string, number> = {};
  return meals.map((m) => {
    n[m.slot] = (n[m.slot] ?? 0) + 1;
    return { ...m, id: `${m.slot}-${n[m.slot]}` };
  });
}

const d = (zh: string, en: string): Dish => ({ zh, en });

/** 離線示範用的一日菜單：只用煮熟、清淡的食物，避開種子資料的禁忌清單；少量多餐。 */
export const LOCAL_PLAN: Meal[] = renumber([
  makeMeal('', 'breakfast', '08:00', [d('白粥', 'Rice congee'), d('全熟蒸蛋', 'Fully cooked steamed egg'), d('燙青菜', 'Blanched greens')], true),
  makeMeal('', 'snack', '10:30', [d('香蕉', 'Banana'), d('蘇打餅乾', 'Plain crackers')], false),
  makeMeal('', 'lunch', '12:30', [d('軟飯', 'Soft rice'), d('清蒸魚（全熟）', 'Fully steamed fish'), d('炒青菜', 'Stir-fried greens'), d('豆腐湯', 'Tofu soup')], true),
  makeMeal('', 'snack', '15:30', [d('溫豆漿', 'Warm soy milk')], true),
  makeMeal('', 'dinner', '18:30', [d('雞肉麵線（雞肉煮熟）', 'Chicken noodle soup (chicken cooked through)'), d('燙地瓜葉', 'Blanched sweet-potato leaves')], true),
].map(withSupplement));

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
    const dishes: Dish[] = Array.isArray(r.items)
      ? (r.items as unknown[])
          .map((x) => (typeof x === 'string' ? d(x, x) : x && typeof x === 'object' ? d(String((x as Record<string, unknown>).zh ?? ''), String((x as Record<string, unknown>).en ?? (x as Record<string, unknown>).zh ?? '')) : d('', '')))
          .filter((x) => x.zh)
      : splitDishes(zh, en);
    const time = typeof r.time === 'string' ? r.time : DEFAULT_TIME[slot];
    out.push({ ...makeMeal(`${slot}-${i}`, slot, time, dishes), protein: typeof r.protein === 'boolean' ? r.protein : PROTEIN.test(`${zh} ${en}`) });
  });
  return out.length ? renumber(out.sort((a, b) => a.time.localeCompare(b.time))).map(withSupplement) : null;
}

function splitDishes(zh: string, en: string): Dish[] {
  const zs = zh.split(/[、，,]/).map((x) => x.trim()).filter(Boolean);
  const es = en.split(/,\s*/).map((x) => x.trim()).filter(Boolean);
  return zs.map((z, i) => d(z, zs.length === es.length ? es[i]! : z));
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

// ---------- 自訂菜單 ----------

/** 使用者改過的餐：meal id → 菜名清單（原文）。 */
export type CustomMenu = Record<string, { slot: Slot; time: string; dishes: string[] }>;

export const menuKey = (circleId: string) => `wl-nutrition-menu-${circleId}`;
const suggestedKey = (circleId: string) => `wl-nutrition-suggested-${circleId}`;
const inpatientKey = (circleId: string) => `wl-nutrition-inpatient-${circleId}`;

export const loadCustomMenu = (circleId: string) => loadLocal<CustomMenu>(menuKey(circleId), {});
export const saveCustomMenu = (circleId: string, menu: CustomMenu) => saveLocal(menuKey(circleId), menu);

/** 把使用者的自訂菜單套到建議菜單上；沒改過的餐維持建議。 */
export function applyCustom(plan: Meal[], custom: CustomMenu): Meal[] {
  return plan.map((m) => {
    const c = custom[m.id];
    if (!c || c.slot !== m.slot) return m;
    return { ...makeMeal(m.id, m.slot, m.time, c.dishes.map((x) => d(x, x))), custom: true };
  });
}

/** 存下最近一次伺服器排的建議菜單，讓「今天」頁離線時也能顯示同一份。 */
export const cacheSuggested = (circleId: string, plan: Meal[]) => saveLocal(suggestedKey(circleId), plan);

/** 目前看到的菜單：自訂 > 伺服器建議（快取）> 離線建議。 */
export function currentMenu(circleId: string): Meal[] {
  const cached = loadLocal<Meal[] | null>(suggestedKey(circleId), null);
  const base = Array.isArray(cached) && cached.length && cached.every((m) => Array.isArray(m.dishes)) ? cached : LOCAL_PLAN;
  return applyCustom(base, loadCustomMenu(circleId));
}

/** 跟營養頁一樣向伺服器拿建議菜單，拿到就快取並套上自訂菜單。 */
export async function fetchMenu(circleId: string, date: string): Promise<Meal[] | null> {
  const inpatient = loadLocal<boolean>(inpatientKey(circleId), false);
  const json = await apiGet(`/circles/${encodeURIComponent(circleId)}/nutrition-plan?date=${date}&inpatient=${inpatient ? 1 : 0}`);
  const p = normalizePlan(json);
  if (!p) return null;
  cacheSuggested(circleId, p);
  return applyCustom(p, loadCustomMenu(circleId));
}

/** 找出某個時段的那一餐；點心可能有好幾份，取時間最接近的。 */
export function mealFor(menu: Meal[], slot: Slot, time?: string): Meal | undefined {
  const same = menu.filter((m) => m.slot === slot);
  if (same.length <= 1 || !time) return same[0];
  const min = (t: string) => {
    const [h, mm] = t.split(':').map(Number);
    return (h ?? 0) * 60 + (mm ?? 0);
  };
  return [...same].sort((a, b) => Math.abs(min(a.time) - min(time)) - Math.abs(min(b.time) - min(time)))[0];
}

// ---------- 禁忌比對與推薦 ----------

export type AvoidItem = (typeof seed.nutrition.avoid)[number];

/** 種子禁忌 id → 常見說法。只列具體的詞，避免「生」「奶」這種太廣的字誤判。 */
const AVOID_WORDS: Record<string, RegExp> = {
  grapefruit: /葡萄柚|柚子|文旦|grapefruit|pomelo/i,
  raw: /生魚片|生食|生蛋|生肉|生蠔|刺身|沙西米|壽司|半熟|溏心|三分熟|五分熟|生菜沙拉|沙拉|sashimi|sushi|raw|runny|rare|tartare|salad|oyster/i,
  alcohol: /酒|菸|煙|麻油雞|alcohol|beer|wine|liquor|sake|whisky|vodka|cigarette|smok/i,
  herbal: /中藥|草藥|藥燉|藥膳|燉補|黃連|人參|人蔘|靈芝|當歸|四物|十全|保健食品|herbal|ginseng/i,
  'raw-milk': /生乳|生牛奶|未殺菌|未經殺菌|raw milk|unpasteuri[sz]ed/i,
  'bubble-tea': /手搖|珍珠|珍奶|奶茶|波霸|飲料店|bubble tea|boba|milk tea/i,
};

/** 文字裡提到哪些禁忌食物。 */
export function avoidHits(text: string): AvoidItem[] {
  const x = text.trim();
  if (!x) return [];
  return seed.nutrition.avoid.filter((a) => AVOID_WORDS[a.id]?.test(x) || x.includes(a.zh) || x.toLowerCase().includes(a.en.toLowerCase()));
}

/** 各餐的推薦菜：全熟、清淡、不含禁忌，取自衛教原則與種子菜單。 */
const SUGGEST: Record<Slot, Dish[]> = {
  breakfast: [d('白粥', 'Rice congee'), d('全熟蒸蛋', 'Fully cooked steamed egg'), d('鮮魚粥（全熟）', 'Fish congee, fully cooked'), d('熱豆漿', 'Hot soy milk'), d('饅頭', 'Steamed bun'), d('燕麥粥', 'Oatmeal'), d('燙青菜', 'Blanched greens'), SUPPLEMENT],
  lunch: [d('軟飯', 'Soft rice'), d('清蒸魚（全熟）', 'Fully steamed fish'), d('家常豆腐', 'Braised tofu'), d('炒青菜', 'Stir-fried greens'), d('雞肉飯（雞胸肉煮熟）', 'Chicken rice, cooked through'), d('蘿蔔排骨湯', 'Pork rib and radish soup'), d('蔬菜湯麵', 'Vegetable noodle soup'), SUPPLEMENT],
  dinner: [d('雞肉麵線（雞肉煮熟）', 'Chicken noodle soup, cooked through'), d('清燉牛肉湯', 'Clear beef soup'), d('全熟蒸蛋', 'Fully cooked steamed egg'), d('燙地瓜葉', 'Blanched sweet-potato leaves'), d('清蒸魚（全熟）', 'Fully steamed fish'), d('豆腐湯', 'Tofu soup'), SUPPLEMENT],
  snack: [d('香蕉', 'Banana'), d('木瓜（去皮）', 'Papaya, peeled'), d('蘇打餅乾', 'Soda crackers'), d('溫豆漿', 'Warm soy milk'), d('保久乳', 'UHT milk'), d('雞蛋布丁（市售密封）', 'Sealed egg pudding'), d('茶葉蛋', 'Tea egg')],
};

/** 打到禁忌時，改推這些比較安全的替代。 */
const INSTEAD: Record<string, Dish[]> = {
  grapefruit: [d('香蕉', 'Banana'), d('木瓜（去皮）', 'Papaya, peeled')],
  raw: [d('清蒸魚（全熟）', 'Fully steamed fish'), d('全熟蒸蛋', 'Fully cooked steamed egg'), d('燙青菜', 'Blanched greens')],
  alcohol: [d('清燉雞湯', 'Clear chicken soup'), d('溫開水', 'Warm water')],
  herbal: [d('清燉排骨湯', 'Clear pork rib soup'), SUPPLEMENT],
  'raw-milk': [d('保久乳', 'UHT milk'), d('殺菌鮮奶（加熱）', 'Pasteurised milk, warmed')],
  'bubble-tea': [d('溫豆漿', 'Warm soy milk'), d('自己泡的熱茶（少糖）', 'Home-brewed hot tea, little sugar')],
};

/** 依餐別、已選的菜與正在輸入的字，排出推薦清單；不推禁忌、不推已經有的。 */
export function suggestDishes(slot: Slot, current: string[], typed: string, limit = 6): Dish[] {
  const hits = avoidHits(typed);
  const pool = [...hits.flatMap((h) => INSTEAD[h.id] ?? []), ...SUGGEST[slot]];
  const q = typed.trim().toLowerCase();
  const seen = new Set(current);
  const out: Dish[] = [];
  const ranked = q && !hits.length ? [...pool.filter((x) => x.zh.includes(q) || x.en.toLowerCase().includes(q)), ...pool] : pool;
  for (const x of ranked) {
    if (seen.has(x.zh) || seen.has(x.en) || avoidHits(`${x.zh} ${x.en}`).length) continue;
    seen.add(x.zh);
    out.push(x);
    if (out.length >= limit) break;
  }
  return out;
}
