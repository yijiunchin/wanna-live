import { estimateCareCost, type CareCostInput, type CareCostResult } from '@wannalive/finance';

const DAYS_PER_MONTH = 30;

/**
 * 簡易備援試算（正式模型尚未就緒或拋錯時使用），沿用 @wannalive/finance 的慣例：
 * 每日藥費於第 1..days 天支出；每月淨額於第 30、60、90… 天入帳；事件正為收入、負為支出。
 */
export function simpleEstimate(input: CareCostInput): CareCostResult {
  const { days, startingCash, dailyDrugCost, monthlyIncome, monthlyLiving, events, reserveFloor } = input;
  const net = monthlyIncome - monthlyLiving;
  let bal = startingCash;
  let minBal = startingCash;
  let firstShortfallDay: number | null = startingCash < reserveFloor ? 0 : null;
  const path: CareCostResult['path'] = [{ day: 0, balance: startingCash }];
  for (let d = 1; d <= days; d++) {
    bal -= dailyDrugCost;
    if (d % DAYS_PER_MONTH === 0) bal += net;
    for (const e of events) if (e.day === d) bal += e.amount;
    path.push({ day: d, balance: bal });
    if (bal < minBal) minBal = bal;
    if (bal < reserveFloor && firstShortfallDay === null) firstShortfallDay = d;
  }
  const maxShortfall = Math.max(0, reserveFloor - minBal);
  const maxOutflow = Math.max(0, startingCash - minBal);
  return { requiredStartingCash: reserveFloor + maxOutflow, maxShortfall, firstShortfallDay, path };
}

export function runEstimate(input: CareCostInput): { result: CareCostResult; fallback: boolean } {
  try {
    const result = estimateCareCost(input);
    if (!result || !Array.isArray(result.path)) throw new Error('bad result');
    // 正式模型的 path 從第 1 天開始；補上期初點方便畫圖。
    const path = result.path[0]?.day === 0 ? result.path : [{ day: 0, balance: input.startingCash }, ...result.path];
    return { result: { ...result, path }, fallback: false };
  } catch {
    return { result: simpleEstimate(input), fallback: true };
  }
}
