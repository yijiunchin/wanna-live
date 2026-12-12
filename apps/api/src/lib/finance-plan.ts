// 治療費用頁的試算輸入：逐日估算（daily）、按月記帳（monthly）、首年準備金（year）與依療程回推（course）。
// 金額欄位可以是 null（使用者還沒填）；有值時必須在範圍內。存檔前一律經過 sanitizeFinancePlan。
import { badRequest } from './http';

export const CASE_STATUSES = ['actual', 'estimate', 'demo', 'unverified', 'pending'] as const;
export const MONTH_FIELDS = ['netIncome', 'insuranceReceived', 'living', 'medical', 'copay', 'transport', 'paidCare'] as const;

export const PLAN_MODES = ['daily', 'monthly', 'year', 'course'] as const;

type Money = number | null;
export interface FinancePlan {
  mode: (typeof PLAN_MODES)[number];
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
  /** 首年準備金：只有可動用資金、保留餘額與策略。舊存檔可能沒有。 */
  year?: { cash: Money; floor: Money; keep: boolean };
  /** 依療程回推準備金。舊存檔可能沒有。 */
  course?: {
    years: Money;
    cash: Money;
    reserve: Money;
    interval: Money;
    fee: Money;
    events: { type: 'expense' | 'claim'; day: number; amount: number }[];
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
  if (!(PLAN_MODES as readonly unknown[]).includes(p.mode)) throw badRequest('mode 需為 daily、monthly、year 或 course');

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
  const plan: FinancePlan = {
    mode: p.mode as FinancePlan['mode'],
    daily,
    monthly: { initialCash: money(m.initialCash, 'monthly.initialCash', { whole: true }), months },
  };

  if (p.year !== undefined) {
    const y = obj(p.year, 'year');
    if (typeof y.keep !== 'boolean') throw badRequest('year.keep 需為 true 或 false');
    plan.year = { cash: money(y.cash, 'year.cash', { whole: true }), floor: money(y.floor, 'year.floor', { whole: true }), keep: y.keep };
  }
  if (p.course !== undefined) {
    const c = obj(p.course, 'course');
    if (!Array.isArray(c.events) || c.events.length > 200) throw badRequest('course.events 需為最多 200 筆的陣列');
    const years = money(c.years, 'course.years');
    if (years !== null && years > 100) throw badRequest('course.years 需為 0–100');
    plan.course = {
      years,
      cash: money(c.cash, 'course.cash', { whole: true }),
      reserve: money(c.reserve, 'course.reserve', { whole: true }),
      interval: money(c.interval, 'course.interval', { whole: true }),
      fee: money(c.fee, 'course.fee', { whole: true }),
      events: c.events.map((raw, i) => {
        const e = obj(raw, `course.events[${i}]`);
        if (e.type !== 'expense' && e.type !== 'claim') throw badRequest('course.events.type 需為 expense 或 claim');
        return { type: e.type, day: int(e.day, 'course.events.day', 1, 36500), amount: money(e.amount, 'course.events.amount', { whole: true }) ?? 0 };
      }),
    };
  }
  return plan;
}
