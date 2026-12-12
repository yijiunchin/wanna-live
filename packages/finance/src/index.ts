// 由 finance agent 實作。公開介面（api 與 app 依此呼叫）：
import { simulateDaily, type DayEntry } from './daily';

export * from './daily';
export * from './monthly';
export * from './case';
export * from './case-demo';
export * from './first-year';

/** 一個「月」固定為 30 天：第 m 月涵蓋第 30(m−1)+1 至 30m 天。 */
export const DAYS_PER_MONTH = 30;

export interface CareCostInput {
  /** 估算天數 */
  days: number;
  /** 期初現金（元） */
  startingCash: number;
  /** 每日固定藥費（元），例如維持用標靶藥 */
  dailyDrugCost: number;
  /** 每月家庭收入與生活支出（元） */
  monthlyIncome: number;
  monthlyLiving: number;
  /** 一次性事件：第幾天、金額（正為收入、負為支出）、說明 */
  events: { day: number; amount: number; label: string }[];
  /** 想守住的最低餘額（元） */
  reserveFloor: number;
}
export interface CareCostResult {
  /** 為了全程不低於 reserveFloor，期初需要的現金 */
  requiredStartingCash: number;
  /** 最大缺口與發生日 */
  maxShortfall: number;
  firstShortfallDay: number | null;
  /** 每日餘額 */
  path: { day: number; balance: number }[];
  /** 分次補款計畫：餘額跌破 reserveFloor 當天補回 reserveFloor（day 0 為期初） */
  topUps?: { day: number; amount: number; before: number; after: number }[];
  /** 分次補款總額 */
  totalTopUp?: number;
}

const MAX_DAYS = 36500;

function assertFinite(value: number, label: string, min = -Infinity): void {
  if (!Number.isFinite(value) || value < min) throw new Error(`Invalid ${label}: ${value}`);
}

/**
 * 照護費用估算。逐日模型建立在 `simulateDaily` 上，慣例如下：
 * - 每日藥費 `dailyDrugCost` 在第 1 至 `days` 天每天記一筆支出。
 * - 每月淨額 `monthlyIncome − monthlyLiving` 於每個 30 天月份的月底（第 30、60、90… 天）入帳，
 *   只計入估算期內完整的月份；不足 30 天的尾段不認列（與舊版 estimateCourse「期末付款、期後不提前認列」一致）。
 * - `events[].amount` 正為收入、負為支出；`day` 超過 `days` 的事件不認列。
 * - 同日收支按日終合計，只比較日終餘額。
 * - `path[d].balance` 為不補款時第 d 天日終餘額 B_d = startingCash − 累計淨流出。
 * - `requiredStartingCash = reserveFloor + max(0, 最大累計淨流出)`，恆 ≥ reserveFloor。
 * - 缺口以 reserveFloor 為基準：`maxShortfall = max(0, max_d(reserveFloor − B_d))`（含期初 d = 0），
 *   恆等於 `max(0, requiredStartingCash − startingCash)`；`firstShortfallDay` 為首個 B_d < reserveFloor 的日序，
 *   期初即不足時為 0，全程未跌破為 null。
 */
export function estimateCareCost(input: CareCostInput): CareCostResult {
  const { days, startingCash, dailyDrugCost, monthlyIncome, monthlyLiving, events, reserveFloor } = input;
  if (!Number.isSafeInteger(days) || days < 1 || days > MAX_DAYS) {
    throw new Error(`days must be an integer from 1 to ${MAX_DAYS}`);
  }
  assertFinite(startingCash, 'startingCash');
  assertFinite(dailyDrugCost, 'dailyDrugCost', 0);
  assertFinite(monthlyIncome, 'monthlyIncome', 0);
  assertFinite(monthlyLiving, 'monthlyLiving', 0);
  assertFinite(reserveFloor, 'reserveFloor', 0);
  for (const e of events) {
    if (!Number.isSafeInteger(e.day) || e.day < 1) throw new Error(`Invalid event day: ${e.day}`);
    assertFinite(e.amount, 'event amount');
  }

  // simulateDaily 的 entry 金額為「流出」：支出為正、收入為負。
  const ledger: DayEntry[][] = Array.from({ length: days }, () => []);
  if (dailyDrugCost) for (const day of ledger) day.push(['drug', dailyDrugCost]);
  const monthlyNet = monthlyIncome - monthlyLiving;
  if (monthlyNet) {
    for (let d = DAYS_PER_MONTH; d <= days; d += DAYS_PER_MONTH) ledger[d - 1]!.push(['monthly', -monthlyNet]);
  }
  for (const e of events) {
    if (e.day <= days && e.amount) ledger[e.day - 1]!.push([e.label, -e.amount]);
  }

  const sim = simulateDaily(ledger, startingCash, reserveFloor, null, 0, 0);
  const path = sim.path.map((p) => ({ day: p.d, balance: p.raw }));

  let maxShortfall = Math.max(0, reserveFloor - startingCash);
  let firstShortfallDay: number | null = startingCash < reserveFloor ? 0 : null;
  for (const p of path) {
    const shortfall = reserveFloor - p.balance;
    if (shortfall > 0 && firstShortfallDay === null) firstShortfallDay = p.day;
    if (shortfall > maxShortfall) maxShortfall = shortfall;
  }

  return {
    requiredStartingCash: sim.K,
    maxShortfall,
    firstShortfallDay,
    path,
    topUps: sim.plan.map((t) => ({ day: t.d, amount: t.amount, before: t.before, after: t.after })),
    totalTopUp: sim.paid,
  };
}
