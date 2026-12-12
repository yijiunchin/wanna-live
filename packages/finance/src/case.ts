/**
 * 個案按月現金流：移植 `reference/ALL-Case-Actual/case_model.R` 的 `case_cashflow`。
 *
 * 每月淨現金流 G_t = 實領收入 + 當月實際入帳理賠 − (生活 + 自費醫療 + 部分負擔 + 交通 + 付費照顧)，
 * 月底餘額 B_t = 期初現金 + Σ_{s≤t} G_s，缺口 = max(0, −B_t)。
 * 只計算從第 1 月起「連續」已核對的月份（實際、含估計、示範）；遇到未核對或待補就停，
 * 後面的月份即使有金額也不計算。
 */
import type { MonthlyFlowRow } from './monthly';

/** 對應 R 匯出表的 data_status：實際／含估計／示範／未核對／待補 */
export type CaseDataStatus = 'actual' | 'estimate' | 'demo' | 'unverified' | 'pending';

export const CASE_EXPENSE_FIELDS = ['living', 'medical', 'copay', 'transport', 'paidCare'] as const;

export interface CaseMonth extends MonthlyFlowRow {
  /** 當月實際入帳的理賠（元） */
  insuranceReceived: number;
  status: CaseDataStatus;
}

export interface CaseMonthResult {
  month: number;
  status: CaseDataStatus;
  /** false 表示此月或更早的月份尚未核對，以下金額皆為 null */
  calculated: boolean;
  netIncome: number | null;
  expense: number | null;
  insuranceReceived: number | null;
  net: number | null;
  cumulativeNet: number | null;
  balance: number | null;
  gap: number | null;
  reserveThroughMonth: number | null;
}

export interface CaseSummary {
  calculatedMonths: number;
  fullYearAvailable: boolean;
  containsDemo: boolean;
  containsEstimates: boolean;
  initialCash: number;
  insuranceReceived: number;
  lastMonthBalance: number;
  peakGap: number;
  firstShortfallMonth: number | null;
  /** 已計算月份內，月底餘額都不為負所需的期初現金 */
  requiredInitialCash: number;
}

const COMPLETE: ReadonlySet<CaseDataStatus> = new Set(['actual', 'estimate', 'demo']);
const MONEY_FIELDS = ['netIncome', ...CASE_EXPENSE_FIELDS, 'insuranceReceived'] as const;

/** 是否計入計算的資料狀態 */
export const isCaseStatusComplete = (s: CaseDataStatus): boolean => COMPLETE.has(s);

function assertWhole(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid or missing whole-number values in ${label}`);
}

export interface CaseCashflowResult {
  months: CaseMonthResult[];
  summary: CaseSummary;
}

export function caseCashflow(months: readonly CaseMonth[], initialCash: number): CaseCashflowResult {
  assertWhole(initialCash, 'initial cash');
  if (months.length !== 12 || months.some((m, i) => m.month !== i + 1)) {
    throw new Error('Provide months 1 to 12 in order.');
  }
  let horizon = 0;
  while (horizon < 12 && COMPLETE.has(months[horizon]!.status)) horizon++;
  if (horizon === 0) throw new Error('Check month 1 and record its complete cash flow first.');

  const used = months.slice(0, horizon);
  for (const m of used) for (const f of MONEY_FIELDS) assertWhole(m[f], f);

  let cumulativeNet = 0;
  let reserve = 0;
  let peakGap = 0;
  let firstShortfallMonth: number | null = null;
  const results: CaseMonthResult[] = months.map((m, i) => {
    if (i >= horizon) {
      return {
        month: m.month,
        status: m.status,
        calculated: false,
        netIncome: null,
        expense: null,
        insuranceReceived: null,
        net: null,
        cumulativeNet: null,
        balance: null,
        gap: null,
        reserveThroughMonth: null,
      };
    }
    const expense = CASE_EXPENSE_FIELDS.reduce((s, f) => s + m[f], 0);
    const net = m.netIncome + m.insuranceReceived - expense;
    cumulativeNet += net;
    reserve = Math.max(reserve, -cumulativeNet);
    const balance = initialCash + cumulativeNet;
    const gap = Math.max(0, -balance);
    if (gap > 0 && firstShortfallMonth === null) firstShortfallMonth = m.month;
    peakGap = Math.max(peakGap, gap);
    return {
      month: m.month,
      status: m.status,
      calculated: true,
      netIncome: m.netIncome,
      expense,
      insuranceReceived: m.insuranceReceived,
      net,
      cumulativeNet,
      balance,
      gap,
      reserveThroughMonth: reserve,
    };
  });

  return {
    months: results,
    summary: {
      calculatedMonths: horizon,
      fullYearAvailable: horizon === 12,
      containsDemo: used.some((m) => m.status === 'demo'),
      containsEstimates: used.some((m) => m.status === 'estimate'),
      initialCash,
      insuranceReceived: used.reduce((s, m) => s + m.insuranceReceived, 0),
      lastMonthBalance: initialCash + cumulativeNet,
      peakGap,
      firstShortfallMonth,
      requiredInitialCash: reserve,
    },
  };
}
