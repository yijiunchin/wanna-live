/**
 * 治療首年家庭準備金：移植舊版 `ALL-Demo.html` 首年總覽用到、但不在 daily.ts 的部分。
 * - 合成案例的 365 天交易與預設金額
 * - 自訂額外支出、類別開關
 * - 多情境加權（可接受的不足機率反推目標準備金）
 * - 匯出展示版時的去識別化（相對日、各類累計取百元）
 */
import { type DayEntry, simulateDaily } from './daily';
import demoDays from './fixtures/v0-demo-days.json';

/** 舊版首年總覽的合成案例：365 天，金額單位新臺幣元。 */
export const FIRST_YEAR_DEMO_DAYS = demoDays as unknown as readonly (readonly DayEntry[])[];
/** 合成案例的預設可動用資金與保留餘額。 */
export const FIRST_YEAR_DEMO_CASH = 320000;
export const FIRST_YEAR_DEMO_FLOOR = 20000;
/** 多情境的額外支出落在第 217 天（與舊版 simulate 的預設相同）。 */
export const SCENARIO_SHOCK_DAY = 217;

/** 舊版交易類別。 */
export const DAY_CATEGORIES = ['medical', 'reg', 'claim', 'pair', 'collection', 'train', 'hotel', 'family', 'extra'] as const;
export type DayCategory = (typeof DAY_CATEGORIES)[number];
/** 「調整我的支出條件」可以關掉的類別；理賠（學生團保）與住院醫療不能關。 */
export const OPTIONAL_CATEGORIES = ['pair', 'collection', 'train', 'hotel', 'family'] as const;
export type OptionalCategory = (typeof OPTIONAL_CATEGORIES)[number];

/** 在第 `day` 天（1 起算）加一筆自訂支出；金額為 0 或日序超出範圍時原樣回傳。 */
export function withExtraExpense(days: readonly (readonly DayEntry[])[], amount: number, day: number): DayEntry[][] {
  return days.map((entries, i) =>
    amount && i + 1 === day ? [...entries, ['extra', amount, '使用者設定', '自訂情境'] as DayEntry] : [...entries],
  );
}

export interface Scenario {
  /** 第 217 天額外支出（元） */
  amount: number;
  /** 權重（%） */
  weight: number;
}

export interface ScenarioRisk {
  /** 有權重（> 0）的情境數 */
  weighted: number;
  /** 期初所需 K 大於可動用資金 u 的情境數 */
  failing: number;
  /** 上述情境的權重合計（%） */
  failWeight: number;
  /** 依可接受的不足機率反推的目標準備金 */
  target: number;
}

/**
 * 多情境加權：每個情境在第 217 天多一筆支出，各自算出全程所需期初資金 K。
 * 不足機率 = K > u 的情境權重合計；目標準備金 = K 由小到大累積權重首次達到 (100 − alpha)% 的那一個 K。
 * 權重合計須為 100%，金額為非負整數，alpha 在 [0, 100)。
 */
export function scenarioRisk(
  days: readonly (readonly DayEntry[])[],
  u: number,
  L: number,
  options: Readonly<Record<string, boolean>> | null,
  scenarios: readonly Scenario[],
  alpha: number,
): ScenarioRisk {
  const weights = scenarios.map((s) => s.weight);
  if (
    weights.some((w) => !Number.isFinite(w) || w < 0) ||
    Math.abs(weights.reduce((a, b) => a + b, 0) - 100) > 1e-8 ||
    scenarios.some((s) => !Number.isSafeInteger(s.amount) || s.amount < 0) ||
    !(alpha >= 0 && alpha < 100)
  ) {
    throw new Error('請確認權重合計 100%、金額非負且容許機率小於 100%。');
  }
  const risks = scenarios
    .map((s) => ({ k: simulateDaily(days, u, L, options, s.amount, SCENARIO_SHOCK_DAY).K, w: s.weight }))
    .filter((x) => x.w > 0)
    .sort((a, b) => a.k - b.k);
  const failing = risks.filter((x) => x.k > u);
  let sum = 0;
  let target = risks[risks.length - 1]!.k;
  for (const x of risks) {
    sum += x.w;
    if (sum >= 100 - alpha - 1e-8) {
      target = x.k;
      break;
    }
  }
  return { weighted: risks.length, failing: failing.length, failWeight: failing.reduce((a, b) => a + b.w, 0), target };
}

/**
 * 去識別化：每天先依類別合計，再把各類別的累計金額取到百元，當天記錄累計差額。
 * 各類別全年合計與原資料相差不到 50 元，個別交易的日期與金額看不出來。
 */
export function redactDays(days: readonly (readonly DayEntry[])[]): DayEntry[][] {
  const running: Record<string, number> = {};
  const prior: Record<string, number> = {};
  return days.map((entries) => {
    const by: Record<string, number> = {};
    for (const [k, v] of entries) by[k] = (by[k] ?? 0) + v;
    return Object.entries(by)
      .map(([k, v]): DayEntry => {
        running[k] = (running[k] ?? 0) + v;
        const rounded = Math.sign(running[k]!) * Math.round(Math.abs(running[k]!) / 100) * 100;
        const delta = rounded - (prior[k] ?? 0);
        prior[k] = rounded;
        return [k, delta, '類別彙總', '各類累計取百元'];
      })
      .filter((x) => x[1] !== 0);
  });
}
