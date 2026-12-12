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

export type FinanceMode = 'daily' | 'monthly' | 'year' | 'course';

/** 首年準備金：只存可動用資金、保留餘額與策略；匯入的 Excel 不存。 */
export interface YearForm {
  cash: string;
  floor: string;
  keep: boolean;
}

export interface CourseEvent {
  id: number;
  type: 'expense' | 'claim';
  day: string;
  amount: string;
}
/** 依療程回推準備金的輸入。 */
export interface CourseForm {
  years: string;
  cash: string;
  reserve: string;
  interval: string;
  fee: string;
  events: CourseEvent[];
}

export interface FinanceForm {
  mode: FinanceMode;
  daily: DailyForm;
  monthly: { cash: string; rows: LedgerRow[] };
  year: YearForm;
  course: CourseForm;
}

type Money = number | null;
export interface FinancePlan {
  mode: FinanceMode;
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
  /** 舊存檔沒有這兩項，讀回時用預設值 */
  year?: { cash: Money; floor: Money; keep: boolean };
  course?: {
    years: Money;
    cash: Money;
    reserve: Money;
    interval: Money;
    fee: Money;
    events: { type: 'expense' | 'claim'; day: number; amount: number }[];
  };
}

let courseId = 1;
export const newCourseEventId = () => courseId++;
/** 舊版 DEMO-Guide 的示範假設：療程 2 年、手上 15,000 元、保留 2,000 元、每 30 天付 8,000 元。 */
export const DEFAULT_COURSE = (): CourseForm => ({
  years: '2',
  cash: '15000',
  reserve: '2000',
  interval: '30',
  fee: '8000',
  events: [
    { id: newCourseEventId(), type: 'expense', day: '1', amount: '10000' },
    { id: newCourseEventId(), type: 'claim', day: '45', amount: '5000' },
  ],
});
export const DEFAULT_YEAR: YearForm = { cash: '320000', floor: '20000', keep: true };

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
    year: { cash: money(f.year.cash.replaceAll(',', ''), { whole: true }), floor: money(f.year.floor.replaceAll(',', ''), { whole: true }), keep: f.year.keep },
    course: {
      years: ((y) => (y !== null && y <= 100 ? y : null))(money(f.course.years)),
      cash: money(f.course.cash, { whole: true }),
      reserve: money(f.course.reserve, { whole: true }),
      interval: money(f.course.interval, { whole: true }),
      fee: money(f.course.fee, { whole: true }),
      events: f.course.events.flatMap((e) => {
        const day = Number(e.day);
        const amount = money(e.amount, { whole: true });
        if (e.day.trim() === '' || !Number.isInteger(day) || day < 1 || day > 36500 || amount === null) return [];
        return [{ type: e.type, day, amount }];
      }),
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
    year: p.year ? { cash: text(p.year.cash), floor: text(p.year.floor), keep: p.year.keep } : { ...DEFAULT_YEAR },
    course: p.course
      ? {
          years: text(p.course.years),
          cash: text(p.course.cash),
          reserve: text(p.course.reserve),
          interval: text(p.course.interval),
          fee: text(p.course.fee),
          events: p.course.events.map((e) => ({ id: newCourseEventId(), type: e.type, day: String(e.day), amount: String(e.amount) })),
        }
      : DEFAULT_COURSE(),
  };
}
