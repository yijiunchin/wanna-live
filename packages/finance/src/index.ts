// 由 finance agent 實作。公開介面（api 與 app 依此呼叫）：
export interface CareCostInput {
  /** 估算天數 */
  days: number;
  /** 期初現金（元） */
  startingCash: number;
  /** 每日固定藥費（元），例如維持用標靶藥 */
  dailyDrugCost: number;
  /** 每月家庭收入與生活支出（元） */
  monthlyIncome: number;
  monthlyLiving: number;
  /** 一次性事件：第幾天、金額（正為收入、負為支出）、說明 */
  events: { day: number; amount: number; label: string }[];
  /** 想守住的最低餘額（元） */
  reserveFloor: number;
}
export interface CareCostResult {
  /** 為了全程不低於 reserveFloor，期初需要的現金 */
  requiredStartingCash: number;
  /** 最大缺口與發生日 */
  maxShortfall: number;
  firstShortfallDay: number | null;
  /** 每日餘額 */
  path: { day: number; balance: number }[];
}
export function estimateCareCost(_input: CareCostInput): CareCostResult {
  throw new Error('not implemented');
}
