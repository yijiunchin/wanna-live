// 治療費用頁的表單狀態（輸入框字串）與存到 /api/circles/:id/finance-plan 的格式互轉。
// 伺服器端的驗證在 apps/api/src/lib/finance-plan.ts；這裡只送它會接受的值，不合法的金額送 null。
import type { CaseDataStatus } from '@wannalive/finance';
import { LEDGER_FIELDS, type LedgerField, type LedgerRow } from './ledger';

export interface Ev {
  id: number;
  day: string;
  amount: string;
  label: string;
  kind: 'out' | 'in';
}

export interface DailyForm {
  days: string;
  start: string;
  drug: string;
  income: string;
  living: string;
  reserve: string;
  events: Ev[];
}

export interface FinanceForm {
  mode: 'daily' | 'monthly';
  daily: DailyForm;
  monthly: { cash: string; rows: LedgerRow[] };
}

type Money = number | null;
export interface FinancePlan {
  mode: 'daily' | 'monthly';
  daily: {
    days: number;
    startingCash: Money;
    dailyDrugCost: Money;
    monthlyIncome: Money;
    monthlyLiving: Money;
    reserveFloor: Money;
    events: { day: number; amount: number; label: string; kind: 'in' | 'out' }[];
  };
  monthly: { initialCash: Money; months: ({ month: number; status: CaseDataStatus } & Record<LedgerField, Money>)[] };
}

export const DEFAULT_DAILY: DailyForm = { days: '180', start: '300000', drug: '', income: '45000', living: '35000', reserve: '50000', events: [] };

const MAX = 1e10;
const money = (v: string, { min = 0, whole = false } = {}): Money => {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= MAX && (!whole || Number.isInteger(n)) ? n : null;
};
const text = (v: Money) => (v === null ? '' : String(v));

let nextId = 1;

export function toPlan(f: FinanceForm): FinancePlan {
  const d = f.daily;
  return {
    mode: f.mode,
    daily: {
      days: Math.max(1, Math.min(3650, Math.round(Number(d.days)) || 1)),
      startingCash: money(d.start, { min: -MAX }),
      dailyDrugCost: money(d.drug),
      monthlyIncome: money(d.income),
      monthlyLiving: money(d.living),
      reserveFloor: money(d.reserve),
      events: d.events.flatMap((e) => {
        const day = Math.round(Number(e.day));
        const amount = money(e.amount);
        if (e.day.trim() === '' || !Number.isFinite(day) || day < 1 || day > 3650 || amount === null) return [];
        return [{ day, amount, label: e.label.slice(0, 100), kind: e.kind }];
      }),
    },
    monthly: {
      initialCash: money(f.monthly.cash, { whole: true }),
      months: f.monthly.rows.map((r) => ({
        month: r.month,
        status: r.status,
        ...(Object.fromEntries(LEDGER_FIELDS.map((k) => [k, money(r[k], { whole: true })])) as Record<LedgerField, Money>),
      })),
    },
  };
}

export function fromPlan(p: FinancePlan): FinanceForm {
  const d = p.daily;
  return {
    mode: p.mode,
    daily: {
      days: String(d.days),
      start: text(d.startingCash),
      drug: text(d.dailyDrugCost),
      income: text(d.monthlyIncome),
      living: text(d.monthlyLiving),
      reserve: text(d.reserveFloor),
      events: d.events.map((e) => ({ id: nextId++, day: String(e.day), amount: String(e.amount), label: e.label, kind: e.kind })),
    },
    monthly: {
      cash: text(p.monthly.initialCash),
      rows: p.monthly.months.map(
        (m) => ({ month: m.month, status: m.status, ...Object.fromEntries(LEDGER_FIELDS.map((k) => [k, text(m[k])])) }) as LedgerRow,
      ),
    },
  };
}
