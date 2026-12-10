import { describe, expect, it } from 'vitest';
import {
  capitalRisk,
  monthlyCashflow,
  monthlyNetFlows,
  reserveQuantile,
  reserveTailMean,
  type MonthlyFlowRow,
} from './monthly';

// packages/finance/reference/ALL-R-First-Year/ALL-R-First-Year/inputs/monthly_demo.csv
// (identical to ALL-Case-Import/case_demo.csv without the insurance column)
const rows: [number, number, number, number, number, number][] = [
  // net_income, living, medical, copay, transport, paid_care
  [54000, 60000, 18000, 0, 2000, 4000],
  [56000, 60000, 12000, 0, 2000, 2000],
  [57000, 60000, 5000, 0, 1000, 1000],
  [59000, 60000, 1000, 0, 1000, 0],
  [59000, 60000, 1000, 0, 1000, 0],
  [59000, 60000, 1000, 0, 1000, 0],
  [59500, 60000, 1000, 0, 500, 0],
  [59500, 60000, 1000, 0, 500, 0],
  [59500, 60000, 1000, 0, 500, 0],
  [59500, 60000, 1000, 0, 500, 0],
  [59500, 60000, 1000, 0, 500, 0],
  [59500, 60000, 1000, 0, 500, 0],
];
const flows: MonthlyFlowRow[] = rows.map(([netIncome, living, medical, copay, transport, paidCare], i) => ({
  month: i + 1,
  netIncome,
  living,
  medical,
  copay,
  transport,
  paidCare,
}));

describe('monthlyCashflow: hand-computed small case', () => {
  it('B_t = initial + cumulative G_t; gap, reserve and summary', () => {
    // G = [-10, +5, -20], initial 8.
    // B = [8-10, -2+5, 3-20] = [-2, 3, -17]; gaps [2, 0, 17]; cumulative [-10, -5, -25]
    // reserveThroughMonth = cummax(max(-cum,0)) = [10, 10, 25].
    const r = monthlyCashflow([-10, 5, -20], 8);
    expect(r.rows.map((x) => x.balance)).toEqual([-2, 3, -17]);
    expect(r.rows.map((x) => x.gap)).toEqual([2, 0, 17]);
    expect(r.rows.map((x) => x.reserveThroughMonth)).toEqual([10, 10, 25]);
    expect(r.summary).toEqual({
      peakGap: 17,
      peakGapMonth: 3,
      firstShortMonth: 1,
      finalBalance: -17,
      requiredReserve: 25,
    });
  });
  it('ties on peak gap report the earliest month; no gap reports nulls', () => {
    expect(monthlyCashflow([-5, 5, -5], 0).summary).toMatchObject({ peakGap: 5, peakGapMonth: 1 });
    expect(monthlyCashflow([1, 2], 0).summary).toMatchObject({
      peakGap: 0,
      peakGapMonth: null,
      firstShortMonth: null,
      requiredReserve: 0,
    });
  });
});

describe('monthlyCashflow: reproduces R / Excel acceptance numbers', () => {
  // inputs/baseline_settings.csv: initial_cash 10,000, benefit 60,000, early month 2, late month 3.
  const run = (receiptMonth: number) =>
    monthlyCashflow(monthlyNetFlows(flows, { receiptMonth, benefit: 60000 }), 10000);
  const cases = { none: run(13), early: run(2), late: run(3) };

  it('reference/ALL-R-First-Year/ALL-R-First-Year/inputs/excel_benchmark.csv: all 36 month-end balances', () => {
    // Also cashflow-workbook.test.mjs (v0-actuarial) hand check: month-12 end -71k / -11k / -11k.
    expect(cases.none.rows.map((r) => r.balance / 1000)).toEqual([-20, -40, -50, -53, -56, -59, -61, -63, -65, -67, -69, -71]);
    expect(cases.early.rows.map((r) => r.balance / 1000)).toEqual([-20, 20, 10, 7, 4, 1, -1, -3, -5, -7, -9, -11]);
    expect(cases.late.rows.map((r) => r.balance / 1000)).toEqual([-20, -40, 10, 7, 4, 1, -1, -3, -5, -7, -9, -11]);
  });
  it('cashflow-workbook.test.mjs (v0-actuarial): max shortfall 71k/20k/40k in months 12/1/2', () => {
    expect([cases.none, cases.early, cases.late].map((c) => [c.summary.peakGap, c.summary.peakGapMonth, c.summary.firstShortMonth])).toEqual([
      [71000, 12, 1],
      [20000, 1, 1],
      [40000, 2, 1],
    ]);
  });
  it('reference/ALL-R-First-Year/ALL-R-First-Year/results/deterministic_monthly.csv: cumulative_net and peak_reserve', () => {
    expect(cases.none.rows[0]!.cumulativeNet).toBe(-30000);
    expect(cases.early.rows[1]!.cumulativeNet).toBe(10000);
    expect([cases.none, cases.early, cases.late].map((c) => c.summary.requiredReserve)).toEqual([81000, 30000, 50000]);
  });
});

// reference/ALL-R-First-Year/ALL-R-First-Year/inputs/demo_weights.csv
const scenarios: [number, number, number, number][] = [
  // receipt_month, extra_cost, independent_bp, clustered_bp (stress_month = 2)
  [2, 0, 5250, 5550],
  [2, 25000, 1400, 1400],
  [2, 60000, 350, 50],
  [3, 0, 1500, 1500],
  [3, 25000, 400, 400],
  [3, 60000, 100, 100],
  [4, 0, 600, 300],
  [4, 25000, 160, 160],
  [4, 60000, 40, 340],
  [13, 0, 150, 150],
  [13, 25000, 40, 40],
  [13, 60000, 10, 10],
];
const reserveOf = (receiptMonth: number, extraCost: number) =>
  monthlyCashflow(monthlyNetFlows(flows, { receiptMonth, benefit: 60000, stressMonth: 2, extraCost }), 0).summary
    .requiredReserve;
const reserves = scenarios.map(([m, x]) => reserveOf(m, x));
const fixedReserves = scenarios.map(([, x]) => reserveOf(2, x));
const independent = scenarios.map((s) => s[2]);
const clustered = scenarios.map((s) => s[3]);

describe('scenario reserves and weighted tail measures (risk_model.R)', () => {
  it('reference/ALL-R-First-Year/ALL-R-First-Year/results/scenario_paths.csv: required_reserve per scenario', () => {
    expect(reserves).toEqual([30000, 46000, 81000, 50000, 75000, 110000, 60000, 85000, 120000, 81000, 106000, 141000]);
    expect(fixedReserves.slice(0, 3)).toEqual([30000, 46000, 81000]);
  });

  it('weighted quantile / tail mean on a hand-computed toy', () => {
    // reserves [10, 30, 20] with weights 50% / 10% / 40% -> sorted 10(5000), 20(4000), 30(1000)
    // cdf 5000, 9000, 10000: P90 = 20 (cdf hits 9000), P95 = 30.
    // ES80 tail = 2000 bp: 30 x 1000 + 20 x 1000 -> (30000 + 20000) / 2000 = 25.
    expect(reserveQuantile([10, 30, 20], [5000, 1000, 4000], 0.9)).toBe(20);
    expect(reserveQuantile([10, 30, 20], [5000, 1000, 4000], 0.95)).toBe(30);
    expect(reserveTailMean([10, 30, 20], [5000, 1000, 4000], 0.8)).toBe(25);
  });

  it('reference/ALL-R-First-Year/ALL-R-First-Year/results/reserve_summary.csv: P90/P95/ES95 for all three models', () => {
    const summary = (r: number[], bp: number[]) => [
      reserveQuantile(r, bp, 0.9),
      reserveQuantile(r, bp, 0.95),
      reserveTailMean(r, bp, 0.95),
    ];
    // "fixed_early",46000,46000,81000
    expect(summary(fixedReserves, independent)).toEqual([46000, 46000, 81000]);
    // "independent",75000,81000,94400
    expect(summary(reserves, independent)[0]).toBe(75000);
    expect(summary(reserves, independent)[1]).toBe(81000);
    expect(summary(reserves, independent)[2]).toBeCloseTo(94400, 6);
    // "clustered",75000,85000,116600
    expect(summary(reserves, clustered)[0]).toBe(75000);
    expect(summary(reserves, clustered)[1]).toBe(85000);
    expect(summary(reserves, clustered)[2]).toBeCloseTo(116600, 6);
  });

  it('reference/ALL-R-First-Year/ALL-R-First-Year/results/capital_risk.csv: rows at initial_cash 50,000', () => {
    // "independent",50000,0.185,4905,26513.5135135135
    const a = capitalRisk(reserves, independent, 50000);
    expect(a.shortfallProbability).toBeCloseTo(0.185, 12);
    expect(a.expectedPeakGap).toBeCloseTo(4905, 9);
    expect(a.meanPeakGapWhenShort).toBeCloseTo(26513.5135135135, 6);
    // "clustered",50000,0.155,5775,37258.064516129
    const b = capitalRisk(reserves, clustered, 50000);
    expect(b.shortfallProbability).toBeCloseTo(0.155, 12);
    expect(b.expectedPeakGap).toBeCloseTo(5775, 9);
    expect(b.meanPeakGapWhenShort).toBeCloseTo(37258.064516129, 6);
    // no shortfall -> null (R: NA)
    expect(capitalRisk(reserves, independent, 150000).meanPeakGapWhenShort).toBeNull();
  });

  it('rejects weights that do not sum to 10,000 basis points', () => {
    expect(() => reserveQuantile([1, 2], [5000, 4000], 0.9)).toThrow();
    expect(() => reserveTailMean([1], [10000, 0], 0.9)).toThrow();
  });
});
