import { describe, expect, it } from 'vitest';
import { estimateCareCost, type CareCostInput } from './index';

const base: CareCostInput = {
  days: 3,
  startingCash: 0,
  dailyDrugCost: 0,
  monthlyIncome: 0,
  monthlyLiving: 0,
  events: [],
  reserveFloor: 0,
};

describe('estimateCareCost: hand-computed cases', () => {
  it('drug cost only: balance falls 10 a day; required = floor + max cumulative outflow', () => {
    // start 100, drug 10/day, floor 50, 3 days.
    // balances: 90, 80, 70; max cumulative outflow = 30 -> required = 50 + 30 = 80.
    // Lowest balance 70 >= floor 50 -> no shortfall.
    const r = estimateCareCost({ ...base, startingCash: 100, dailyDrugCost: 10, reserveFloor: 50 });
    expect(r.path).toEqual([
      { day: 1, balance: 90 },
      { day: 2, balance: 80 },
      { day: 3, balance: 70 },
    ]);
    expect(r.requiredStartingCash).toBe(80);
    expect(r.maxShortfall).toBe(0);
    expect(r.firstShortfallDay).toBeNull();
  });

  it('monthly income minus living is booked on day 30, 60, … (month end); partial months are not booked', () => {
    // income 1,000, living 400 -> +600 on day 30. Event on day 31: -100 (expense).
    // day 29 balance 0, day 30 balance 600, day 31 balance 500.
    const r = estimateCareCost({
      ...base,
      days: 31,
      monthlyIncome: 1000,
      monthlyLiving: 400,
      events: [{ day: 31, amount: -100, label: '掛號' }],
    });
    expect(r.path[28]).toEqual({ day: 29, balance: 0 });
    expect(r.path[29]).toEqual({ day: 30, balance: 600 });
    expect(r.path[30]).toEqual({ day: 31, balance: 500 });
    expect(r.requiredStartingCash).toBe(0);
    // 29-day horizon: no complete month, so the monthly net is never booked.
    const short = estimateCareCost({ ...base, days: 29, monthlyIncome: 1000, monthlyLiving: 400 });
    expect(short.path.every((p) => p.balance === 0)).toBe(true);
  });

  it('drug cost + monthly surplus + one-off expense: shortfall size and first day', () => {
    // start 500, drug 20/day, income 900, living 600 (+300 on day 30 and 60),
    // expense 200 on day 10, floor 100, 60 days.
    // day 10: 500 - 10*20 - 200 = 100 (= floor, not short)
    // day 11: 80 (< floor -> first shortfall day 11)
    // day 30: 500 - 600 - 200 + 300 = 0
    // day 59: 500 - 1180 - 200 + 300 = -580 (lowest)
    // day 60: -580 - 20 + 300 = -300
    // max cumulative outflow = 500 - (-580) = 1,080 -> required = 100 + 1,080 = 1,180
    // max shortfall = 100 - (-580) = 680 (= 1,180 - 500)
    const r = estimateCareCost({
      days: 60,
      startingCash: 500,
      dailyDrugCost: 20,
      monthlyIncome: 900,
      monthlyLiving: 600,
      events: [{ day: 10, amount: -200, label: '自費檢查' }],
      reserveFloor: 100,
    });
    expect(r.path[9]!.balance).toBe(100);
    expect(r.path[10]!.balance).toBe(80);
    expect(r.path[29]!.balance).toBe(0);
    expect(r.path[58]!.balance).toBe(-580);
    expect(r.path[59]!.balance).toBe(-300);
    expect(r.requiredStartingCash).toBe(1180);
    expect(r.maxShortfall).toBe(680);
    expect(r.firstShortfallDay).toBe(11);
    // optional top-up plan from simulateDaily: first top-up on day 11 of 20 (80 -> 100)
    expect(r.topUps?.[0]).toEqual({ day: 11, amount: 20, before: 80, after: 100 });
  });

  it('starting below the floor is a day-0 shortfall', () => {
    // start 30, floor 50, nothing happens: required 50, shortfall 20 on day 0.
    const r = estimateCareCost({ ...base, days: 1, startingCash: 30, reserveFloor: 50 });
    expect(r.requiredStartingCash).toBe(50);
    expect(r.maxShortfall).toBe(20);
    expect(r.firstShortfallDay).toBe(0);
  });

  it('income events arrive the same day as cost and net at day end; required never below the floor', () => {
    // day 1: drug 50, claim +80 -> net +30. Floor 40, start 0: start is short (day 0), required = 40.
    const r = estimateCareCost({
      ...base,
      days: 1,
      dailyDrugCost: 50,
      reserveFloor: 40,
      events: [{ day: 1, amount: 80, label: '理賠' }],
    });
    expect(r.path).toEqual([{ day: 1, balance: 30 }]);
    expect(r.requiredStartingCash).toBe(40);
    expect(r.maxShortfall).toBe(40);
  });

  it('ignores events outside the horizon and rejects invalid input', () => {
    const r = estimateCareCost({ ...base, days: 2, events: [{ day: 3, amount: -999, label: '期後' }] });
    expect(r.requiredStartingCash).toBe(0);
    expect(() => estimateCareCost({ ...base, days: 0 })).toThrow();
    expect(() => estimateCareCost({ ...base, days: 1.5 })).toThrow();
    expect(() => estimateCareCost({ ...base, dailyDrugCost: -1 })).toThrow();
    expect(() => estimateCareCost({ ...base, startingCash: Number.NaN })).toThrow();
    expect(() => estimateCareCost({ ...base, events: [{ day: 0, amount: 1, label: 'x' }] })).toThrow();
  });

  it('identity: maxShortfall = max(0, requiredStartingCash - startingCash)', () => {
    const input: CareCostInput = {
      days: 120,
      startingCash: 3000,
      dailyDrugCost: 37,
      monthlyIncome: 52000,
      monthlyLiving: 50500,
      events: [
        { day: 5, amount: -6000, label: '住院' },
        { day: 70, amount: 4000, label: '理賠' },
      ],
      reserveFloor: 1000,
    };
    const r = estimateCareCost(input);
    expect(r.maxShortfall).toBe(Math.max(0, r.requiredStartingCash - input.startingCash));
    expect(estimateCareCost({ ...input, startingCash: r.requiredStartingCash }).maxShortfall).toBe(0);
  });
});
