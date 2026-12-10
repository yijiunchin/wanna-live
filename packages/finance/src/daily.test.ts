import { describe, expect, it } from 'vitest';
import {
  courseDaysFromYears,
  estimateCourse,
  familyStress,
  simulateDaily,
  type DayEntry,
} from './daily';
import demoDays from './fixtures/v0-demo-days.json';

const demo = demoDays as unknown as DayEntry[][];

describe('simulateDaily: hand-computed small cases', () => {
  it('tracks raw and funded balances and plans a top-up when the day-end balance falls below the floor', () => {
    // u = 100, L = 50.
    // Day 1: outflow 30  -> raw 70, funded 70 (>= 50, no top-up), cost 30, K = max(50, 50+30) = 80.
    // Day 2: outflow 40  -> raw 30, funded 30 (< 50) -> top-up 20, funded 50, cost 70, K = 120.
    // Day 3: inflow -60  -> raw 90, funded 110, cost 10, K stays 120.
    const r = simulateDaily([[['a', 30]], [['b', 40]], [['claim', -60]]], 100, 50);
    expect(r.K).toBe(120);
    expect(r.paid).toBe(20);
    expect(r.plan).toEqual([{ d: 2, amount: 20, before: 30, after: 50 }]);
    expect(r.path.map((p) => p.raw)).toEqual([70, 30, 90]);
    expect(r.path.map((p) => p.funded)).toEqual([70, 50, 110]);
  });

  it('records a day-0 top-up when starting cash is already below the floor', () => {
    // u = 10, L = 30 -> top up 20 on day 0; funded starts at 30. No flows -> K = L = 30.
    const r = simulateDaily([[]], 10, 30);
    expect(r.plan).toEqual([{ d: 0, amount: 20, before: 10, after: 30 }]);
    expect(r.paid).toBe(20);
    expect(r.K).toBe(30);
  });

  it('nets same-day entries at day end and honours options/shock like the old simulate', () => {
    // Day 1: +100 out, -100 in -> net 0, no top-up even though intraday it would dip.
    // Day 2: 'skip' entry disabled by options; shock 7 lands on day 2 -> raw 5 - 7 = -2.
    const r = simulateDaily(
      [[['x', 100], ['y', -100]], [['skip', 1000]]],
      5,
      0,
      { skip: false },
      7,
      2,
    );
    expect(r.path.map((p) => p.raw)).toEqual([5, -2]);
    expect(r.plan).toEqual([{ d: 2, amount: 2, before: -2, after: 0 }]);
    expect(r.K).toBe(7);
  });
});

describe('simulateDaily: reproduces verified v0-actuarial numbers', () => {
  // git show v0-actuarial:"Final Demo/ALL-Demo-Day-Kit/VERIFICATION.md" (line 28) and verification/bilingual.cjs:
  // u = 320,000; L = 20,000 -> first top-up day 176 of 94,400; L = 0 -> 74,400.
  it('ALL-Demo.html synthetic case, floor 20,000: day-176 top-up 94,400', () => {
    const r = simulateDaily(demo, 320000, 20000);
    expect(r.plan[0]).toEqual({ d: 176, amount: 94400, before: -74400, after: 20000 });
  });
  it('ALL-Demo.html synthetic case, floor 0: day-176 top-up 74,400', () => {
    const r = simulateDaily(demo, 320000, 0);
    expect(r.plan[0]).toEqual({ d: 176, amount: 74400, before: -74400, after: 0 });
  });
  it('ALL-Demo.html synthetic case: K and total top-up pinned from running the old JS simulate', () => {
    // Regression pin: values produced by v0-actuarial simulate() (not hand-computed).
    expect(simulateDaily(demo, 320000, 20000)).toMatchObject({ K: 575550, paid: 255550 });
    expect(simulateDaily(demo, 320000, 0)).toMatchObject({ K: 555550, paid: 235550 });
  });
});

describe('familyStress (verification/daily.test.cjs)', () => {
  // 80,000 - 30,000 (day 210) - 10,000 (day 217) = 40,000 before the extra expense on day 217.
  const cases: [number, number, number, number][] = [
    [0, 40000, 0, 0],
    [20000, 20000, 0, 0],
    [30000, 10000, 10000, 0],
    [60000, -20000, 40000, 20000],
  ];
  for (const [extra, balance, reserve, settle] of cases) {
    it(`day-217 extra expense ${extra}`, () => {
      for (const [floor, needed] of [
        [20000, reserve],
        [0, settle],
      ] as const) {
        const r = familyStress(extra, floor);
        expect(r.path[216]!.raw).toBe(balance);
        expect(r.plan[0]?.d ?? null).toBe(needed ? 217 : null);
        expect(r.paid).toBe(needed);
        expect(r.path[223]!.raw).toBe(balance + 30000);
      }
    });
  }
  it('VERIFICATION.md: shock 45,000 on day 217 needs a 25,000 top-up', () => {
    const r = familyStress(45000, 20000);
    expect(r.plan).toEqual([{ d: 217, amount: 25000, before: -5000, after: 20000 }]);
  });
});

describe('estimateCourse (verification/daily.test.cjs + DEMO-Guide.md)', () => {
  it('claim availability day changes required cash and first top-up', () => {
    for (const [claimDay, required, topUp] of [
      [2, 15000, 0],
      [4, 20000, 5000],
    ] as const) {
      const r = estimateCourse(4, 15000, 2000, 3, 8000, [
        { day: 1, type: 'expense', amount: 10000 },
        { day: claimDay, type: 'claim', amount: 5000 },
      ]);
      expect(r.K).toBe(required);
      expect(r.plan[0]?.amount ?? 0).toBe(topUp);
      expect(r.plan[0]?.d ?? null).toBe(topUp ? 3 : null);
    }
  });
  it('a claim on the last day counts; one after the course does not', () => {
    const events = [{ day: 30, type: 'claim' as const, amount: 5000 }];
    expect(estimateCourse(30, 0, 2000, 30, 8000, events).K).toBe(5000);
    expect(estimateCourse(30, 0, 2000, 30, 8000, [{ ...events[0]!, day: 31 }]).K).toBe(10000);
    expect(() => estimateCourse(36501, 0, 0, 30, 0, [])).toThrow();
  });
  it('converts years to days', () => {
    expect(courseDaysFromYears(1.5)).toBe(548);
    expect(courseDaysFromYears(2)).toBe(730);
    for (const bad of [NaN, 0, -1, 101]) expect(() => courseDaysFromYears(bad)).toThrow();
    expect(estimateCourse(730, 0, 2000, 365, 8000, [{ day: 730, type: 'claim', amount: 5000 }]).K).toBe(13000);
    expect(estimateCourse(730, 0, 2000, 365, 8000, [{ day: 731, type: 'claim', amount: 5000 }]).K).toBe(18000);
  });

  // DEMO-Guide.md: defaults cash 15,000, reserve 2,000, every 30 days pay 8,000,
  // expense 10,000 on day 1, claim 5,000 on day 45.
  const defaults = [
    { day: 1, type: 'expense' as const, amount: 10000 },
    { day: 45, type: 'claim' as const, amount: 5000 },
  ];
  it('DEMO-Guide.md: 2-year course needs 199,000; first top-up day 30 of 5,000', () => {
    // 2,000 + 10,000 + 24 x 8,000 - 5,000 = 199,000. Day 30: 15,000 - 10,000 - 8,000 = -3,000 -> top up 5,000.
    const r = estimateCourse(courseDaysFromYears(2), 15000, 2000, 30, 8000, defaults);
    expect(r.K).toBe(199000);
    expect(r.plan[0]).toEqual({ d: 30, amount: 5000, before: -3000, after: 2000 });
  });
  it('DEMO-Guide.md: 1.5-year course needs 151,000', () => {
    // 2,000 + 10,000 + 18 x 8,000 - 5,000 = 151,000.
    expect(estimateCourse(courseDaysFromYears(1.5), 15000, 2000, 30, 8000, defaults).K).toBe(151000);
  });
});
