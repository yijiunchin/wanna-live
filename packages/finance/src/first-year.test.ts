import { describe, expect, it } from 'vitest';
import { simulateDaily, type DayEntry } from './daily';
import {
  FIRST_YEAR_DEMO_CASH,
  FIRST_YEAR_DEMO_DAYS,
  FIRST_YEAR_DEMO_FLOOR,
  redactDays,
  scenarioRisk,
  withExtraExpense,
} from './first-year';

/** 217 天、第 1 天支出 100 的小案例。 */
const small: DayEntry[][] = Array.from({ length: 217 }, (_, i) => (i === 0 ? [['a', 100]] : []));

describe('FIRST_YEAR_DEMO', () => {
  it('是 365 天的合成案例，預設金額與舊版相同', () => {
    expect(FIRST_YEAR_DEMO_DAYS).toHaveLength(365);
    expect([FIRST_YEAR_DEMO_CASH, FIRST_YEAR_DEMO_FLOOR]).toEqual([320000, 20000]);
  });

  it('VERIFICATION.md：第 176 天兩種策略分別需補 94,400 與 74,400 元，補前 -74,400 元', () => {
    const keep = simulateDaily(FIRST_YEAR_DEMO_DAYS, 320000, 20000);
    const zero = simulateDaily(FIRST_YEAR_DEMO_DAYS, 320000, 0);
    expect(keep.plan[0]).toEqual({ d: 176, amount: 94400, before: -74400, after: 20000 });
    expect(zero.plan[0]).toEqual({ d: 176, amount: 74400, before: -74400, after: 0 });
    // K = L + 最大累計淨流出，所以兩種策略剛好差一個保留餘額
    expect(keep.K - zero.K).toBe(20000);
  });
});

describe('withExtraExpense', () => {
  it('在指定日加一筆 extra 支出，不改原陣列', () => {
    const days: DayEntry[][] = [[['a', 1]], []];
    const out = withExtraExpense(days, 500, 2);
    expect(out[1]).toEqual([['extra', 500, '使用者設定', '自訂情境']]);
    expect(days[1]).toEqual([]);
    // 手算：u=1000, L=0；第 1 天 −1、第 2 天 −500 → 最大累計流出 501
    expect(simulateDaily(out, 1000, 0).K).toBe(501);
  });

  it('金額 0 時不加交易', () => {
    expect(withExtraExpense([[]], 0, 1)).toEqual([[]]);
  });
});

describe('scenarioRisk', () => {
  // 手算：L=0、u=150。情境額外支出 0／50／100 → K = 100／150／200，權重 60／30／10。
  // K > u 的只有 200 → 1 種、權重 10%。
  const scenarios = [
    { amount: 0, weight: 60 },
    { amount: 50, weight: 30 },
    { amount: 100, weight: 10 },
  ];

  it('容許 5%：累積權重 60、90、100，首次 ≥ 95 的是 K=200', () => {
    expect(scenarioRisk(small, 150, 0, null, scenarios, 5)).toEqual({ weighted: 3, failing: 1, failWeight: 10, target: 200 });
  });

  it('容許 10%：首次 ≥ 90 的是 K=150', () => {
    expect(scenarioRisk(small, 150, 0, null, scenarios, 10).target).toBe(150);
  });

  it('權重 0 的情境不列入', () => {
    const r = scenarioRisk(small, 150, 0, null, [{ amount: 0, weight: 100 }, { amount: 100, weight: 0 }], 5);
    expect(r).toEqual({ weighted: 1, failing: 0, failWeight: 0, target: 100 });
  });

  it('保留餘額 L 會加到每個 K 上', () => {
    expect(scenarioRisk(small, 150, 20, null, scenarios, 5).target).toBe(220);
  });

  it.each([
    [[{ amount: 0, weight: 50 }], 5],
    [[{ amount: -1, weight: 100 }], 5],
    [[{ amount: 0, weight: 100 }], 100],
  ])('不合法的輸入丟錯 %#', (bad, alpha) => {
    expect(() => scenarioRisk(small, 150, 0, null, bad, alpha)).toThrow(/權重合計 100%/);
  });
});

describe('redactDays', () => {
  it('同日同類先合計，再把各類累計取百元、記錄差額', () => {
    const out = redactDays([
      [['train', 1350], ['train', 100]], // 累計 1,450 → 1,500，差額 1,500
      [['train', 1350]], // 累計 2,800 → 2,800，差額 1,300
      [['claim', -42050]], // 累計 −42,050 → −42,100，差額 −42,100
      [['train', 20]], // 累計 2,820 → 2,800，差額 0，不記錄
    ]);
    expect(out).toEqual([
      [['train', 1500, '類別彙總', '各類累計取百元']],
      [['train', 1300, '類別彙總', '各類累計取百元']],
      [['claim', -42100, '類別彙總', '各類累計取百元']],
      [],
    ]);
  });

  it('合成案例去識別化後，每個類別全年合計相差不到 50 元', () => {
    const total = (days: readonly (readonly DayEntry[])[]) => {
      const t: Record<string, number> = {};
      for (const d of days) for (const [k, v] of d) t[k] = (t[k] ?? 0) + v;
      return t;
    };
    const before = total(FIRST_YEAR_DEMO_DAYS);
    const after = total(redactDays(FIRST_YEAR_DEMO_DAYS));
    for (const k of Object.keys(before)) expect(Math.abs(before[k]! - (after[k] ?? 0))).toBeLessThanOrEqual(50);
  });
});
