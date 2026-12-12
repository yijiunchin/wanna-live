import { describe, expect, it } from 'vitest';
import { demoLedger } from './ledger';
import { DEFAULT_COURSE, DEFAULT_DAILY, DEFAULT_YEAR, fromPlan, toPlan, type FinanceForm } from './plan';

const form: FinanceForm = {
  mode: 'monthly',
  daily: { ...DEFAULT_DAILY, drug: '2009', events: [{ id: 1, day: '30', amount: '20000', label: '住院自費', kind: 'out' }] },
  monthly: { cash: '10000', rows: demoLedger() },
  year: { cash: '320,000', floor: '20000', keep: false },
  course: DEFAULT_COURSE(),
};

describe('toPlan', () => {
  it('turns input strings into numbers and blanks into null', () => {
    const blankRow = { ...demoLedger()[0]!, medical: '' };
    const p = toPlan({ ...form, daily: { ...form.daily, drug: '', income: 'abc' }, monthly: { cash: '', rows: [blankRow, ...form.monthly.rows.slice(1)] } });
    expect(p.mode).toBe('monthly');
    expect(p.daily).toMatchObject({ days: 180, startingCash: 300000, dailyDrugCost: null, monthlyIncome: null, monthlyLiving: 35000, reserveFloor: 50000 });
    expect(p.daily.events).toEqual([{ day: 30, amount: 20000, label: '住院自費', kind: 'out' }]);
    expect(p.monthly.initialCash).toBeNull();
    expect(p.monthly.months[0]).toEqual({ month: 1, status: 'demo', netIncome: 54000, insuranceReceived: 0, living: 60000, medical: null, copay: 0, transport: 2000, paidCare: 4000 });
  });

  it('clamps days to 1..3650 and drops events the server would reject', () => {
    const p = toPlan({
      ...form,
      daily: {
        ...form.daily,
        days: '0',
        events: [
          { id: 1, day: '', amount: '5', label: '', kind: 'in' },
          { id: 2, day: '3', amount: '', label: '', kind: 'in' },
          { id: 3, day: '4', amount: '-5', label: '', kind: 'in' },
          { id: 4, day: '5', amount: '7', label: 'ok', kind: 'in' },
        ],
      },
    });
    expect(p.daily.days).toBe(1);
    expect(p.daily.events).toEqual([{ day: 5, amount: 7, label: 'ok', kind: 'in' }]);
  });

  it('drops fractional or negative monthly amounts to null (the table will flag them)', () => {
    const rows = demoLedger();
    rows[0] = { ...rows[0]!, living: '1.5', copay: '-3' };
    const p = toPlan({ ...form, monthly: { cash: '10.5', rows } });
    expect(p.monthly.initialCash).toBeNull();
    expect(p.monthly.months[0]).toMatchObject({ living: null, copay: null });
  });
});

describe('fromPlan', () => {
  it('round-trips with toPlan; events get fresh ids', () => {
    const back = fromPlan(toPlan(form));
    expect(back.mode).toBe('monthly');
    expect(back.monthly).toEqual(form.monthly);
    expect({ ...back.daily, events: back.daily.events.map(({ id: _id, ...e }) => e) }).toEqual({
      ...form.daily,
      events: [{ day: '30', amount: '20000', label: '住院自費', kind: 'out' }],
    });
    expect(typeof back.daily.events[0]!.id).toBe('number');
  });
});

describe('year and course', () => {
  it('存首年準備金的金額（可含千分位）與策略', () => {
    expect(toPlan(form).year).toEqual({ cash: 320000, floor: 20000, keep: false });
    expect(toPlan({ ...form, year: { cash: '1.5', floor: '', keep: true } }).year).toEqual({ cash: null, floor: null, keep: true });
  });

  it('存療程回推的輸入，丟掉伺服器不收的收支', () => {
    const course = { ...DEFAULT_COURSE(), years: '1.5', events: [
      { id: 1, type: 'expense' as const, day: '1', amount: '10000' },
      { id: 2, type: 'claim' as const, day: '0', amount: '5' },
      { id: 3, type: 'claim' as const, day: '45', amount: '' },
    ] };
    expect(toPlan({ ...form, course }).course).toEqual({
      years: 1.5, cash: 15000, reserve: 2000, interval: 30, fee: 8000, events: [{ type: 'expense', day: 1, amount: 10000 }],
    });
  });

  it('讀回時還原；舊存檔沒有 year、course 就用預設值', () => {
    const back = fromPlan(toPlan({ ...form, mode: 'course' }));
    expect(back.mode).toBe('course');
    expect(back.year).toEqual({ cash: '320000', floor: '20000', keep: false });
    expect(back.course.events.map(({ id: _id, ...e }) => e)).toEqual([
      { type: 'expense', day: '1', amount: '10000' },
      { type: 'claim', day: '45', amount: '5000' },
    ]);
    const { year: _y, course: _c, ...old } = toPlan(form);
    const legacy = fromPlan(old);
    expect(legacy.year).toEqual(DEFAULT_YEAR);
    expect(legacy.course.years).toBe('2');
  });
});
