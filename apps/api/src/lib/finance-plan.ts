// 治療費用頁的試算輸入：逐日估算（daily）與按月記帳（monthly）。
// 金額欄位可以是 null（使用者還沒填）；有值時必須在範圍內。存檔前一律經過 sanitizeFinancePlan。
import { badRequest } from './http';

export const CASE_STATUSES = ['actual', 'estimate', 'demo', 'unverified', 'pending'] as const;
export const MONTH_FIELDS = ['netIncome', 'insuranceReceived', 'living', 'medical', 'copay', 'transport', 'paidCare'] as const;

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
    events: { day: number; amount: number; kind: 'in' | 'out'; label: string }[];
  };
  monthly: {
    initialCash: Money;
    months: ({ month: number; status: (typeof CASE_STATUSES)[number] } & Record<(typeof MONTH_FIELDS)[number], Money>)[];
  };
}

const MAX = 1e10;
const obj = (v: unknown, name: string): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw badRequest(`${name} 格式不正確`);
  return v as Record<string, unknown>;
};
/** null 或 min..MAX 的數字；whole 時必須是整數。 */
const money = (v: unknown, name: string, { min = 0, whole = false } = {}): Money => {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > MAX || (whole && !Number.isInteger(v))) {
    throw badRequest(`${name} 需為 ${min} 以上${whole ? '的整數' : '的數字'}`);
  }
  return v;
};
const int = (v: unknown, name: string, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw badRequest(`${name} 需為 ${min}–${max} 的整數`);
  return v;
};

export function sanitizeFinancePlan(input: unknown): FinancePlan {
  const p = obj(input, 'plan');
  if (p.mode !== 'daily' && p.mode !== 'monthly') throw badRequest('mode 需為 daily 或 monthly');

  const d = obj(p.daily, 'daily');
  if (!Array.isArray(d.events) || d.events.length > 200) throw badRequest('daily.events 需為最多 200 筆的陣列');
  const events = d.events.map((raw, i) => {
    const e = obj(raw, `daily.events[${i}]`);
    if (e.kind !== 'in' && e.kind !== 'out') throw badRequest('events.kind 需為 in 或 out');
    return {
      day: int(e.day, 'events.day', 1, 3650),
      amount: money(e.amount, 'events.amount') ?? 0,
      kind: e.kind,
      label: typeof e.label === 'string' ? e.label.slice(0, 100) : '',
    } as const;
  });
  const daily: FinancePlan['daily'] = {
    days: int(d.days, 'daily.days', 1, 3650),
    startingCash: money(d.startingCash, 'daily.startingCash', { min: -MAX }),
    dailyDrugCost: money(d.dailyDrugCost, 'daily.dailyDrugCost'),
    monthlyIncome: money(d.monthlyIncome, 'daily.monthlyIncome'),
    monthlyLiving: money(d.monthlyLiving, 'daily.monthlyLiving'),
    reserveFloor: money(d.reserveFloor, 'daily.reserveFloor'),
    events,
  };

  const m = obj(p.monthly, 'monthly');
  if (!Array.isArray(m.months) || m.months.length !== 12) throw badRequest('monthly.months 需為 12 個月');
  const months = m.months.map((raw, i) => {
    const r = obj(raw, `monthly.months[${i}]`);
    if (r.month !== i + 1) throw badRequest('monthly.months 需依序為第 1–12 月');
    if (!(CASE_STATUSES as readonly unknown[]).includes(r.status)) throw badRequest('monthly.months.status 不正確');
    const row = { month: i + 1, status: r.status as FinancePlan['monthly']['months'][number]['status'] } as FinancePlan['monthly']['months'][number];
    for (const f of MONTH_FIELDS) row[f] = money(r[f], `monthly.months.${f}`, { whole: true });
    return row;
  });
  return { mode: p.mode, daily, monthly: { initialCash: money(m.initialCash, 'monthly.initialCash', { whole: true }), months } };
}
