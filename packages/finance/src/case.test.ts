import { describe, expect, it } from 'vitest';
import { caseCashflow, type CaseMonth, type CaseDataStatus } from './case';
import { CASE_DEMO_INITIAL_CASH, CASE_DEMO_MONTHS } from './case-demo';

// reference/ALL-Case-Import/case_demo.csv（12 個月全為「示範」）
// net_income, living, medical, copay, transport, paid_care, insurance_received
const demo: [number, number, number, number, number, number, number][] = [
  [54000, 60000, 18000, 0, 2000, 4000, 0],
  [56000, 60000, 12000, 0, 2000, 2000, 60000],
  [57000, 60000, 5000, 0, 1000, 1000, 0],
  [59000, 60000, 1000, 0, 1000, 0, 0],
  [59000, 60000, 1000, 0, 1000, 0, 0],
  [59000, 60000, 1000, 0, 1000, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
  [59500, 60000, 1000, 0, 500, 0, 0],
];
const toMonths = (status: (m: number) => CaseDataStatus): CaseMonth[] =>
  demo.map(([netIncome, living, medical, copay, transport, paidCare, insuranceReceived], i) => ({
    month: i + 1,
    netIncome,
    living,
    medical,
    copay,
    transport,
    paidCare,
    insuranceReceived,
    status: status(i + 1),
  }));

const blank = (month: number): CaseMonth => ({
  month,
  netIncome: 0,
  living: 0,
  medical: 0,
  copay: 0,
  transport: 0,
  paidCare: 0,
  insuranceReceived: 0,
  status: 'unverified',
});

describe('caseCashflow: reproduces reference/ALL-Case-Actual R output', () => {
  it('case-results/case_monthly.csv + case_summary.csv: only month 1 verified, initial cash 10,000', () => {
    // case_demo_first_month.csv：第 1 月示範，第 2–12 月「未核對」且金額留白。
    const months = [toMonths(() => 'demo')[0]!, ...Array.from({ length: 11 }, (_, i) => blank(i + 2))];
    const r = caseCashflow(months, 10000);
    expect(r.months[0]).toEqual({
      month: 1,
      status: 'demo',
      calculated: true,
      netIncome: 54000,
      expense: 84000,
      insuranceReceived: 0,
      net: -30000,
      cumulativeNet: -30000,
      balance: -20000,
      gap: 20000,
      reserveThroughMonth: 30000,
    });
    expect(r.months.slice(1).every((m) => !m.calculated && m.balance === null && m.status === 'unverified')).toBe(true);
    expect(r.summary).toEqual({
      calculatedMonths: 1,
      fullYearAvailable: false,
      containsDemo: true,
      containsEstimates: false,
      initialCash: 10000,
      insuranceReceived: 0,
      lastMonthBalance: -20000,
      peakGap: 20000,
      firstShortfallMonth: 1,
      requiredInitialCash: 30000,
    });
  });

  it('ALL-R-First-Year inputs/excel_benchmark.csv "early" case: 12 month-end balances with the payout in month 2', () => {
    // case_demo.csv 的 insurance_received 只在第 2 月入帳 60,000，等同 Excel 驗收的「第 2 月入帳」情境。
    const r = caseCashflow(toMonths(() => 'demo'), 10000);
    expect(r.months.map((m) => (m.balance ?? NaN) / 1000)).toEqual([-20, 20, 10, 7, 4, 1, -1, -3, -5, -7, -9, -11]);
    // deterministic_monthly.csv early：peak_reserve 30,000。
    expect(r.summary).toMatchObject({
      calculatedMonths: 12,
      fullYearAvailable: true,
      insuranceReceived: 60000,
      lastMonthBalance: -11000,
      peakGap: 20000,
      firstShortfallMonth: 1,
      requiredInitialCash: 30000,
    });
  });
});

describe('caseCashflow: hand-computed', () => {
  it('stops at the first month that is not verified, even if later months have amounts', () => {
    // 第 1 月：收入 100 − 支出 (50+30+0+10+0) + 理賠 0 = 10，餘額 5+10 = 15
    // 第 2 月：收入 20 − 支出 60 + 理賠 0 = −40，餘額 −25，缺口 25；累計 −30，所需期初 30
    // 第 3 月「待補」→ 第 4 月雖是「實際」也不計算。
    const m = (month: number, netIncome: number, living: number, status: CaseDataStatus, extra: Partial<CaseMonth> = {}): CaseMonth => ({
      ...blank(month),
      netIncome,
      living,
      status,
      ...extra,
    });
    const months = [
      m(1, 100, 50, 'actual', { medical: 30, transport: 10 }),
      m(2, 20, 60, 'estimate'),
      m(3, 999, 0, 'pending'),
      m(4, 999, 0, 'actual'),
      ...Array.from({ length: 8 }, (_, i) => blank(i + 5)),
    ];
    const r = caseCashflow(months, 5);
    expect(r.months.slice(0, 2).map((x) => [x.net, x.balance, x.gap, x.reserveThroughMonth])).toEqual([
      [10, 15, 0, 0],
      [-40, -25, 25, 30],
    ]);
    expect(r.months[3]).toMatchObject({ calculated: false, balance: null, status: 'actual' });
    expect(r.summary).toMatchObject({
      calculatedMonths: 2,
      containsDemo: false,
      containsEstimates: true,
      lastMonthBalance: -25,
      peakGap: 25,
      firstShortfallMonth: 2,
      requiredInitialCash: 30,
    });
  });

  it('no shortfall reports a null first month and zero reserve', () => {
    const months = Array.from({ length: 12 }, (_, i) => ({ ...blank(i + 1), netIncome: 10, status: 'actual' as const }));
    expect(caseCashflow(months, 0).summary).toMatchObject({ peakGap: 0, firstShortfallMonth: null, requiredInitialCash: 0, lastMonthBalance: 120 });
  });
});

describe('caseCashflow: validation mirrors case_model.R', () => {
  const ok = toMonths(() => 'demo');
  it('rejects a first month that is not verified', () => {
    expect(() => caseCashflow([blank(1), ...ok.slice(1)], 0)).toThrow(/month 1/);
  });
  it('requires months 1 to 12 in order', () => {
    expect(() => caseCashflow(ok.slice(0, 11), 0)).toThrow(/1 to 12/);
    expect(() => caseCashflow([ok[1]!, ok[0]!, ...ok.slice(2)], 0)).toThrow(/1 to 12/);
  });
  it('rejects negative, fractional or missing amounts in calculated months, and bad initial cash', () => {
    expect(() => caseCashflow([{ ...ok[0]!, medical: -1 }, ...ok.slice(1)], 0)).toThrow(/medical/);
    expect(() => caseCashflow([{ ...ok[0]!, living: 1.5 }, ...ok.slice(1)], 0)).toThrow(/living/);
    expect(() => caseCashflow([{ ...ok[0]!, insuranceReceived: Number.NaN }, ...ok.slice(1)], 0)).toThrow(/insuranceReceived/);
    expect(() => caseCashflow(ok, -1)).toThrow(/initial cash/);
    expect(() => caseCashflow(ok, 0.5)).toThrow(/initial cash/);
  });
  it('ignores amounts in months it does not calculate', () => {
    const months = [ok[0]!, { ...blank(2), medical: -5 }, ...ok.slice(2)];
    expect(caseCashflow(months, 0).summary.calculatedMonths).toBe(1);
  });
});

describe('CASE_DEMO_MONTHS', () => {
  it('matches reference/ALL-Case-Import/case_demo.csv as transcribed above, all marked demo, initial cash 10,000', () => {
    expect(CASE_DEMO_MONTHS).toEqual(toMonths(() => 'demo'));
    expect(CASE_DEMO_INITIAL_CASH).toBe(10000);
  });
});
