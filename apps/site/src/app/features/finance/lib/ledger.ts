import {
  CASE_DEMO_MONTHS,
  caseCashflow,
  isCaseStatusComplete,
  type CaseCashflowResult,
  type CaseDataStatus,
  type CaseMonth,
} from '@wannalive/finance';

/** 表格欄位順序：先收入（實領、理賠），再五類支出。 */
export const LEDGER_FIELDS = ['netIncome', 'insuranceReceived', 'living', 'medical', 'copay', 'transport', 'paidCare'] as const;
export type LedgerField = (typeof LEDGER_FIELDS)[number];

/** 表格的一列：金額保留輸入框的字串，空字串代表還沒填。 */
export type LedgerRow = { month: number; status: CaseDataStatus } & Record<LedgerField, string>;

export type LedgerOutcome =
  | { kind: 'ok'; result: CaseCashflowResult }
  | { kind: 'month1' }
  | { kind: 'initial' }
  | { kind: 'missing'; month: number; field: LedgerField }
  | { kind: 'invalid'; month: number; field: LedgerField };

export function demoLedger(): LedgerRow[] {
  return CASE_DEMO_MONTHS.map((m) => ({
    month: m.month,
    status: m.status,
    ...(Object.fromEntries(LEDGER_FIELDS.map((f) => [f, String(m[f])])) as Record<LedgerField, string>),
  }));
}

export function blankLedger(): LedgerRow[] {
  return Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    status: 'unverified' as const,
    ...(Object.fromEntries(LEDGER_FIELDS.map((f) => [f, ''])) as Record<LedgerField, string>),
  }));
}

const whole = (v: string): number | null => {
  const n = Number(v);
  return v.trim() !== '' && Number.isSafeInteger(n) && n >= 0 ? n : null;
};

/**
 * 檢查後交給 `caseCashflow`。只檢查會被計算的月份（第 1 月起連續核對過的月份），
 * 這樣第 1 月未核對、空欄或負數都能指出是哪個月哪一欄，而不是只丟錯誤。
 */
export function runLedger(rows: readonly LedgerRow[], initialCash: string): LedgerOutcome {
  const cash = initialCash.trim() === '' ? 0 : whole(initialCash);
  if (cash === null) return { kind: 'initial' };
  if (!rows[0] || !isCaseStatusComplete(rows[0].status)) return { kind: 'month1' };
  const months: CaseMonth[] = [];
  let counting = true;
  for (const r of rows) {
    counting = counting && isCaseStatusComplete(r.status);
    const m = { month: r.month, status: r.status } as CaseMonth;
    for (const f of LEDGER_FIELDS) {
      if (!counting) {
        m[f] = 0;
        continue;
      }
      if (r[f].trim() === '') return { kind: 'missing', month: r.month, field: f };
      const n = whole(r[f]);
      if (n === null) return { kind: 'invalid', month: r.month, field: f };
      m[f] = n;
    }
    months.push(m);
  }
  return { kind: 'ok', result: caseCashflow(months, cash) };
}
