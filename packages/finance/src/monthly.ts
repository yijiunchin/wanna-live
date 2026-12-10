/**
 * 月現金流與準備金風險量：移植 `reference/ALL-R-First-Year/ALL-R-First-Year/risk_model.R`
 * 的 `cashflow_path`、`reserve_quantile`、`reserve_tail_mean` 與 `risk_tables` 中的資本風險欄位。
 *
 * 記號：G_t 為第 t 月淨現金流（收入 + 理賠 − 支出 − 額外支出），
 * B_t = 期初現金 + Σ_{s≤t} G_s 為月底餘額。權重一律以萬分點（basis points，合計 10,000）表示。
 */

export interface MonthlyFlowRow {
  month: number;
  netIncome: number;
  living: number;
  medical: number;
  copay: number;
  transport: number;
  paidCare: number;
}

export interface MonthlyScenario {
  /** 理賠入帳月；13 表示首年未入帳 */
  receiptMonth: number;
  benefit: number;
  /** 額外支出月，預設 2 */
  stressMonth?: number;
  extraCost?: number;
}

/** R `cashflow_path` 的月淨現金流 G_t。 */
export function monthlyNetFlows(flows: readonly MonthlyFlowRow[], scenario: MonthlyScenario): number[] {
  const { receiptMonth, benefit, stressMonth = 2, extraCost = 0 } = scenario;
  return flows.map((f) => {
    const expense = f.living + f.medical + f.copay + f.transport + f.paidCare;
    const payout = f.month === receiptMonth ? benefit : 0;
    const shock = f.month === stressMonth ? extraCost : 0;
    return f.netIncome + payout - expense - shock;
  });
}

export interface MonthlyRow {
  month: number;
  /** G_t */
  net: number;
  cumulativeNet: number;
  /** B_t */
  balance: number;
  /** max(0, −B_t) */
  gap: number;
  /** 撐到本月底所需期初現金：cummax(max(−累計淨流, 0)) */
  reserveThroughMonth: number;
}

export interface MonthlySummary {
  peakGap: number;
  /** 最高缺口最早出現的月份；無缺口為 null */
  peakGapMonth: number | null;
  firstShortMonth: number | null;
  finalBalance: number;
  /** 全期月底餘額不為負所需期初現金 */
  requiredReserve: number;
}

export function monthlyCashflow(
  netFlows: readonly number[],
  initialCash = 0,
): { rows: MonthlyRow[]; summary: MonthlySummary } {
  let cumulativeNet = 0;
  let reserve = 0;
  const rows: MonthlyRow[] = netFlows.map((net, i) => {
    cumulativeNet += net;
    reserve = Math.max(reserve, -cumulativeNet, 0);
    const balance = initialCash + cumulativeNet;
    return { month: i + 1, net, cumulativeNet, balance, gap: Math.max(0, -balance), reserveThroughMonth: reserve };
  });
  let peakGap = 0;
  let peakGapMonth: number | null = null;
  let firstShortMonth: number | null = null;
  for (const r of rows) {
    if (r.gap > 0 && firstShortMonth === null) firstShortMonth = r.month;
    if (r.gap > peakGap) {
      peakGap = r.gap;
      peakGapMonth = r.month;
    }
  }
  return {
    rows,
    summary: {
      peakGap,
      peakGapMonth,
      firstShortMonth,
      finalBalance: rows.length ? rows[rows.length - 1]!.balance : initialCash,
      requiredReserve: reserve,
    },
  };
}

function validateWeights(reserve: readonly number[], basisPoints: readonly number[]): void {
  if (
    reserve.length === 0 ||
    reserve.length !== basisPoints.length ||
    !basisPoints.every((b) => Number.isSafeInteger(b) && b >= 0 && b <= 10000) ||
    basisPoints.reduce((s, b) => s + b, 0) !== 10000
  ) {
    throw new Error('Each model\'s scenario weights must sum to 10,000 basis points.');
  }
}

/** 加權分位數（R `reserve_quantile`）：累積權重首次達到 p 的最低所需現金。 */
export function reserveQuantile(reserve: readonly number[], basisPoints: readonly number[], probability: number): number {
  validateWeights(reserve, basisPoints);
  const order = reserve
    .map((_, i) => i)
    .sort((a, b) => reserve[a]! - reserve[b]! || a - b)
    .filter((i) => basisPoints[i]! > 0);
  let cdf = 0;
  for (const i of order) {
    cdf += basisPoints[i]!;
    if (cdf >= probability * 10000 - 1e-9) return reserve[i]!;
  }
  throw new Error('probability out of range');
}

/** 尾端平均（R `reserve_tail_mean`，即 ES）：只取湊足尾端 1−p 權重的部分。 */
export function reserveTailMean(reserve: readonly number[], basisPoints: readonly number[], probability: number): number {
  validateWeights(reserve, basisPoints);
  const tailBp = Math.round((1 - probability) * 10000);
  if (tailBp <= 0) throw new Error('probability must be below 1');
  const highestFirst = reserve.map((_, i) => i).sort((a, b) => reserve[b]! - reserve[a]! || a - b);
  let before = 0;
  let sum = 0;
  for (const i of highestFirst) {
    const mass = basisPoints[i]!;
    const used = Math.min(mass, Math.max(tailBp - before, 0));
    sum += reserve[i]! * used;
    before += mass;
  }
  return sum / tailBp;
}

export interface CapitalRisk {
  shortfallProbability: number;
  expectedPeakGap: number;
  /** 已短缺情境的平均最高缺口；無短缺為 null（R 中為 NA） */
  meanPeakGapWhenShort: number | null;
}

/** R `risk_tables` 的 capital 欄位：持有 initialCash 時的短缺機率與缺口。 */
export function capitalRisk(reserve: readonly number[], basisPoints: readonly number[], initialCash: number): CapitalRisk {
  validateWeights(reserve, basisPoints);
  let shortBp = 0;
  let weightedGap = 0;
  reserve.forEach((r, i) => {
    const gap = Math.max(r - initialCash, 0);
    if (gap > 0) shortBp += basisPoints[i]!;
    weightedGap += gap * basisPoints[i]!;
  });
  return {
    shortfallProbability: shortBp / 10000,
    expectedPeakGap: weightedGap / 10000,
    meanPeakGapWhenShort: shortBp > 0 ? weightedGap / shortBp : null,
  };
}
