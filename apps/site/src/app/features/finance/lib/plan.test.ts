import { describe, expect, it } from 'vitest';
import { demoLedger } from './ledger';
import { DEFAULT_DAILY, fromPlan, toPlan, type FinanceForm } from './plan';

const form: FinanceForm = {
  mode: 'monthly',
  daily: { ...DEFAULT_DAILY, drug: '2009', events: [{ id: 1, day: '30', amount: '20000', label: '住院自費', kind: 'out' }] },
  monthly: { cash: '10000', rows: demoLedger() },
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
