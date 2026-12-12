/**
 * 逐日現金流模型：忠實移植 v0-actuarial `Final Demo/ALL-Demo-Day-Kit/ALL-Demo.html`
 * 中的 `simulate`、`estimateCourse`、`familyStress`、`courseDaysFromYears`。
 *
 * 符號慣例（沿用舊版）：每筆 entry 為 `[label, amount]`，amount 為「流出」，
 * 正數是支出、負數是收入（例如理賠 `['claim', -42000]`）。同日收支按日終合計。
 */

/** 匯入 Excel 時，這筆交易對應的原始工作表列（只留在使用者的瀏覽器，不上傳）。 */
export interface SourceRow {
  sheet: string;
  rowNumber: string;
  headers: Record<string, string>;
  values: Record<string, string>;
}

/**
 * 一筆逐日交易：`[類別, 流出金額, 依據, 證據等級, 原始列]`，正為支出、負為收入。
 * 後三個欄位只用來顯示「查看這筆的依據」，不影響計算。
 */
export type DayEntry = readonly [label: string, outflow: number, ref?: string, grade?: string, source?: SourceRow];

export interface TopUp {
  /** 補款日（0 表示期初） */
  d: number;
  amount: number;
  /** 補款前餘額 */
  before: number;
  /** 補款後餘額（等於底線） */
  after: number;
}

export interface DailyPathPoint {
  d: number;
  /** 不補款時的日終餘額 */
  raw: number;
  /** 依補款計畫補足後的日終餘額 */
  funded: number;
  /** 當天補款金額 */
  amount: number;
  entries: DayEntry[];
}

export interface DailySimulation {
  /** 全程守住底線 L 所需期初現金 = L + 最大累計淨流出 */
  K: number;
  plan: TopUp[];
  /** 補款總額（含期初補足） */
  paid: number;
  path: DailyPathPoint[];
}

/**
 * 舊版 `simulate(days,u,L,options,shock,shockDay)` 的逐行移植。
 * @param days 每日交易陣列，`days[i]` 為第 i+1 天
 * @param u 期初可動用現金
 * @param L 底線（保留餘額）
 * @param options 類別開關；`options[label] === false` 的交易略過
 * @param shock 額外支出（流出）
 * @param shockDay 額外支出發生日（1 起算）
 */
export function simulateDaily(
  days: readonly (readonly DayEntry[])[],
  u: number,
  L: number,
  options?: Readonly<Record<string, boolean>> | null,
  shock = 0,
  shockDay = 217,
): DailySimulation {
  let raw = u;
  let funded = Math.max(u, L);
  let cost = 0;
  let paid = Math.max(0, L - u);
  let K = L;
  const path: DailyPathPoint[] = [];
  const plan: TopUp[] = [];
  if (paid) plan.push({ d: 0, amount: paid, before: u, after: funded });
  for (let i = 0; i < days.length; i++) {
    const entries = (days[i] ?? []).filter((t) => options?.[t[0]] !== false);
    const net = entries.reduce((s, t) => s + t[1], 0) + (i + 1 === shockDay ? shock : 0);
    raw -= net;
    funded -= net;
    cost += net;
    K = Math.max(K, L + cost);
    const amount = Math.max(0, L - funded);
    if (amount) {
      plan.push({ d: i + 1, amount, before: funded, after: L });
      funded += amount;
      paid += amount;
    }
    path.push({ d: i + 1, raw, funded, amount, entries });
  }
  return { K, plan, paid, path };
}

export interface CourseEvent {
  day: number;
  type: 'claim' | 'expense';
  amount: number;
}

const inRange = (v: number, min: number, max: number) =>
  Number.isSafeInteger(v) && v >= min && v <= max;

/** 療程年數換算天數（每年 365 天，四捨五入）。 */
export function courseDaysFromYears(years: number): number {
  const days = Math.round(years * 365);
  if (!Number.isFinite(years) || days < 1 || years > 100) {
    throw new Error('請填有效的療程年數，例如 1.5；換算後至少一天，最多 100 年。');
  }
  return days;
}

/**
 * 依預估療程回推準備金。固定付款從第一個間隔期末開始（第 interval、2·interval… 天）；
 * 療程期後的事件不認列。
 */
export function estimateCourse(
  duration: number,
  cash: number,
  reserve: number,
  interval: number,
  fee: number,
  events: readonly CourseEvent[],
): DailySimulation {
  if (!inRange(duration, 1, 36500) || !inRange(interval, 1, 36500)) {
    throw new Error('療程日數與固定付款間隔須為 1 至 36,500 天的整數。');
  }
  if (![cash, reserve, fee].every((v) => inRange(v, 0, 999999999))) {
    throw new Error('資金、保留餘額及每次費用請填 0 至 999,999,999 的整數。');
  }
  if (
    !events.every(
      (e) => inRange(e.day, 1, 36500) && inRange(e.amount, 0, 999999999) && ['claim', 'expense'].includes(e.type),
    )
  ) {
    throw new Error('每筆收支都要有日序（1 至 36,500）和有效的非負整數金額。');
  }
  const days: DayEntry[][] = Array.from({ length: duration }, () => []);
  for (let day = interval; day <= duration; day += interval) {
    if (fee) days[day - 1]!.push(['medical', fee]);
  }
  for (const event of events) {
    if (event.day <= duration) {
      const claim = event.type === 'claim';
      days[event.day - 1]!.push([claim ? 'claim' : 'medical', claim ? -event.amount : event.amount]);
    }
  }
  return simulateDaily(days, cash, reserve, null);
}

/** 家庭壓力測試：期初 80,000 元，第 210 天 30,000、第 217 天 10,000 支出，第 224 天理賠 30,000。 */
export function familyStress(extra: number, floor: number): DailySimulation {
  const days: DayEntry[][] = Array.from({ length: 365 }, () => []);
  days[209] = [['medical', 30000]];
  days[216] = [['medical', 10000]];
  days[223] = [['claim', -30000]];
  return simulateDaily(days, 80000, floor, null, extra, 217);
}
