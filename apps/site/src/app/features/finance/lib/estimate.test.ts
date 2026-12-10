import { describe, expect, it, vi } from 'vitest';
import { runEstimate, simpleEstimate } from './estimate';

// 控制 @wannalive/finance 的行為，測試備援路徑；預設 'real' 用正式模型。
const finance = vi.hoisted(() => ({ mode: 'real' as 'real' | 'throw' | 'bad' | 'withDay0' }));
vi.mock('@wannalive/finance', async (orig) => {
  const mod = await orig<typeof import('@wannalive/finance')>();
  return {
    ...mod,
    estimateCareCost: (i: Parameters<typeof mod.estimateCareCost>[0]) => {
      if (finance.mode === 'throw') throw new Error('boom');
      if (finance.mode === 'bad') return { path: null };
      if (finance.mode === 'withDay0') return { requiredStartingCash: 0, maxShortfall: 0, firstShortfallDay: null, path: [{ day: 0, balance: 1 }] };
      return mod.estimateCareCost(i);
    },
  };
});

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

describe('runEstimate', () => {
  const input = { ...base, reserveFloor: 20_000 };

  it('正式模型可用時不走備援，path 第一點是第 0 天的期初現金', () => {
    const { result, fallback } = runEstimate(input);
    expect(fallback).toBe(false);
    expect(result.path[0]).toEqual({ day: 0, balance: 100_000 });
    expect(result.path.filter((p) => p.day === 0)).toHaveLength(1);
  });

  it('正式模型拋錯或回傳壞資料時改用簡易試算', () => {
    finance.mode = 'throw';
    expect(runEstimate(input)).toEqual({ result: simpleEstimate(input), fallback: true });
    finance.mode = 'bad';
    expect(runEstimate(input).fallback).toBe(true);
    finance.mode = 'withDay0';
    const r = runEstimate(input);
    expect(r.fallback).toBe(false);
    expect(r.result.path).toEqual([{ day: 0, balance: 1 }]);
    finance.mode = 'real';
  });
});
