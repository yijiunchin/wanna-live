import { describe, expect, it } from 'vitest';
import { simpleEstimate } from './estimate';

// 手算：B_d = 100000 − 1000d + 10000·floor(d/30) − 5000·[d ≥ 45]
// 最低點在第 59 天：100000 − 59000 + 10000 − 5000 = 46000；第 60 天 55000。
const base = { days: 60, startingCash: 100_000, dailyDrugCost: 1000, monthlyIncome: 30_000, monthlyLiving: 20_000, events: [{ day: 45, amount: -5000, label: 'x' }] };

describe('simpleEstimate', () => {
  it('不跌破安全線時沒有缺口', () => {
    const r = simpleEstimate({ ...base, reserveFloor: 20_000 });
    expect(r.path[60].balance).toBe(55_000);
    expect(r.path[59].balance).toBe(46_000);
    expect(r.maxShortfall).toBe(0);
    expect(r.firstShortfallDay).toBeNull();
    expect(r.requiredStartingCash).toBe(74_000); // 20000 + (100000 − 46000)
  });

  it('跌破安全線時回報缺口與第一天', () => {
    const r = simpleEstimate({ ...base, reserveFloor: 50_000 });
    // 第 45–59 天：105000 − 1000d < 50000 ⇒ d ≥ 56
    expect(r.firstShortfallDay).toBe(56);
    expect(r.maxShortfall).toBe(4000);
    expect(r.requiredStartingCash).toBe(104_000);
  });
});
